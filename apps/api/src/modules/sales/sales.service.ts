import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import Decimal from 'decimal.js';
import { PrismaService } from '../../prisma/prisma.service';
import { FifoService } from './fifo.service';
import { FinanceService } from '../finance/finance.service';
import { SettingsService } from '../settings/settings.service';
import { LoyaltyService } from '../loyalty/loyalty.service';
import { PackagingService } from '../products/packaging.service';
import { PriceResolverService } from '../products/price-resolver.service';
import { CreateSaleDto } from './dto/create-sale.dto';
import { QuerySaleDto } from './dto/query-sale.dto';
import { recalculateCustomerAr } from '../../common/helpers/balance-recalculation.helper';

export interface PaginatedResult<T> {
  data: T[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

@Injectable()
export class SalesService {
  private readonly logger = new Logger(SalesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly fifoService: FifoService,
    private readonly financeService: FinanceService,
    private readonly settingsService: SettingsService,
    private readonly loyaltyService: LoyaltyService,
    private readonly packagingService: PackagingService,
    private readonly priceResolverService: PriceResolverService,
  ) {}

  // ====================================================================
  // create — full sale transaction with FIFO consumption
  // ====================================================================

  async create(dto: CreateSaleDto, operator: string) {
    if (dto.items.length === 0) {
      throw new BadRequestException('Detail penjualan tidak boleh kosong');
    }

    // Validate customer if provided
    let customer: any = null;
    if (dto.customerId) {
      customer = await this.prisma.customer.findUnique({
        where: { id: dto.customerId },
      });
      if (!customer) {
        throw new NotFoundException(
          `Pelanggan dengan ID ${dto.customerId} tidak ditemukan`,
        );
      }
      if (!customer.isActive) {
        throw new BadRequestException(
          `Pelanggan "${customer.name}" sudah tidak aktif`,
        );
      }
    }

    // DEV-CUST-03: Customer defaultDiscount — applied to items without explicit discount
    const customerDefaultDiscount = customer
      ? new Decimal(customer.defaultDiscount ?? 0)
      : new Decimal(0);

    // DEV-P2-05: Default salesman "0000" when not provided
    // VB6: MdlPenjualan.bas line 106
    let salesmanCommissionRate = new Decimal(0);
    if (!dto.salesmanId) {
      const defaultSalesman = await this.prisma.salesman.findUnique({
        where: { code: '0000' },
      });
      if (defaultSalesman) {
        dto.salesmanId = defaultSalesman.id;
        salesmanCommissionRate = new Decimal(defaultSalesman.commissionRate);
      }
    } else {
      const salesman = await this.prisma.salesman.findUnique({
        where: { id: dto.salesmanId },
      });
      if (!salesman) {
        throw new NotFoundException(
          `Salesman dengan ID ${dto.salesmanId} tidak ditemukan`,
        );
      }
      salesmanCommissionRate = new Decimal(salesman.commissionRate);
    }

    // Validate all products exist and are active
    const productIds = [...new Set(dto.items.map((i) => i.productId))];
    const products = await this.prisma.product.findMany({
      where: { id: { in: productIds } },
      select: {
        id: true,
        code: true,
        name: true,
        isActive: true,
        commission: true,
        isService: true,
        purchasePrice: true,
        defaultDiscount: true,
      },
    });
    const productMap = new Map(products.map((p) => [p.id, p]));

    for (const item of dto.items) {
      const product = productMap.get(item.productId);
      if (!product) {
        throw new NotFoundException(
          `Barang dengan ID ${item.productId} tidak ditemukan`,
        );
      }
      if (!product.isActive) {
        throw new BadRequestException(
          `Barang "${product.code} - ${product.name}" sudah tidak aktif`,
        );
      }
    }

    // Credit limit check for kredit payment
    if (dto.paymentType === 'kredit') {
      if (!dto.customerId) {
        throw new BadRequestException(
          'Pelanggan wajib dipilih untuk pembayaran kredit',
        );
      }
      if (customer && customer.code === '0000') {
        throw new BadRequestException(
          'Pelanggan UMUM tidak bisa melakukan transaksi kredit',
        );
      }

      // DEV-SALE-05: Reject kredit when DP >= estimated total
      let estimatedTotal = new Decimal(0);
      for (const item of dto.items) {
        let lineTotal = new Decimal(item.sellPrice ?? 0).mul(
          new Decimal(item.quantity),
        );
        // DEV-CUST-03: Apply customer defaultDiscount in estimate too
        const effDiscount = (item.discountPct && item.discountPct > 0)
          ? new Decimal(item.discountPct)
          : customerDefaultDiscount;
        if (effDiscount.gt(0)) {
          lineTotal = lineTotal.mul(
            new Decimal(1).minus(effDiscount.div(100)),
          );
        }
        estimatedTotal = estimatedTotal.plus(lineTotal);
      }
      const dp = new Decimal(dto.downPayment ?? 0);
      if (dp.gte(estimatedTotal)) {
        throw new BadRequestException(
          'DP tidak boleh lebih besar atau sama dengan total untuk pembayaran kredit',
        );
      }

      if (customer && Number(customer.creditLimit) > 0) {
        const currentAr = new Decimal(customer.outstandingAr);
        if (
          currentAr
            .plus(estimatedTotal)
            .minus(dp)
            .gt(new Decimal(customer.creditLimit))
        ) {
          throw new BadRequestException(
            `Kredit melebihi limit. AR saat ini: ${currentAr}, limit: ${customer.creditLimit}`,
          );
        }
      }
    }

    const saleDate = new Date(dto.saleDate);
    const headerDiscount = new Decimal(0); // DEV-SALE-16: VB6 only has item-level discount
    const headerTaxRate = new Decimal(0);  // DEV-SALE-16: VB6 only has item-level tax
    const downPayment = new Decimal(dto.downPayment ?? 0);

    return this.prisma.$transaction(
      async (tx) => {
        // Generate invoice number
        const invoiceNumber = await this.generateInvoiceNumber(tx, saleDate);

        // B1/B2/B3: Price resolution before FIFO loop
        const customerPriceType = customer?.priceType ?? 1;
        const groupPricingEnabled = await this.settingsService.getTypedValue<boolean>(
          'group_pricing_enabled', false,
        );

        // Build price overrides map
        const priceOverrides = new Map<string, { price: Decimal; priceLevel: number }>();

        if (groupPricingEnabled) {
          // Load product groups for group pricing — only for items without explicit sellPrice
          const itemsWithoutPrice = dto.items.filter((i) => !i.sellPrice || i.sellPrice === 0);
          if (itemsWithoutPrice.length > 0) {
            const productsWithGroup = await tx.product.findMany({
              where: { id: { in: productIds } },
              select: { id: true, productGroup: true },
            });
            const groupMap = new Map(productsWithGroup.map((p) => [p.id, p.productGroup]));

            const itemsForGrouping = itemsWithoutPrice.map((i) => ({
              productId: i.productId,
              quantity: i.quantity,
              productGroup: groupMap.get(i.productId) ?? null,
            }));

            const groupResults = await this.priceResolverService.resolveGroupPricing(
              tx, itemsForGrouping, customerPriceType,
            );
            for (const [pid, resolved] of groupResults) {
              priceOverrides.set(pid, resolved);
            }
          }
        }

        // Resolve prices for items without explicit sellPrice (not in group pricing)
        for (const item of dto.items) {
          if (!priceOverrides.has(item.productId) && (!item.sellPrice || item.sellPrice === 0)) {
            const resolved = await this.priceResolverService.resolvePrice(
              tx, item.productId, customerPriceType, item.quantity,
            );
            if (resolved.price.gt(0)) {
              priceOverrides.set(item.productId, resolved);
            }
          }
        }

        // Process each item through FIFO
        let subtotal = new Decimal(0);
        const allSaleDetails: any[] = [];

        for (const item of dto.items) {
          const qty = new Decimal(item.quantity);
          const product = productMap.get(item.productId);
          // B1: Use resolved price if available, fallback to DTO sellPrice
          const resolvedPrice = priceOverrides.get(item.productId);
          const sellPrice = resolvedPrice ? resolvedPrice.price : new Decimal(item.sellPrice ?? 0);
          // DEV-P1-04: 3-tier discount precedence: item > product > customer
          const itemDiscount = new Decimal(item.discountPct ?? 0);
          const productDiscount = product?.defaultDiscount ? new Decimal(product.defaultDiscount) : new Decimal(0);
          const discountPct = itemDiscount.gt(0)
            ? itemDiscount
            : productDiscount.gt(0)
              ? productDiscount
              : customerDefaultDiscount;
          const taxPct = new Decimal(item.taxPct ?? 0);

          // DEV-SALE-01: Service items (Jasa) skip FIFO — VB6: MdlPenjualan.bas:128-138
          if (product?.isService) {
            // Calculate line subtotal
            let lineTotal = sellPrice.mul(qty);
            if (discountPct.gt(0)) {
              lineTotal = lineTotal.mul(
                new Decimal(1).minus(discountPct.div(100)),
              );
            }
            if (taxPct.gt(0)) {
              lineTotal = lineTotal.mul(
                new Decimal(1).plus(taxPct.div(100)),
              );
            }
            subtotal = subtotal.plus(lineTotal);

            // A8: Promo validation for service items
            let isPromo = item.isPromo ?? false;
            if (isPromo) {
              const promo = await tx.promotion.findFirst({
                where: {
                  productId: item.productId,
                  isActive: true,
                  startDate: { lte: saleDate },
                  endDate: { gte: saleDate },
                },
              });
              if (!promo) {
                isPromo = false;
              }
            }

            // Service items: costPrice from product.purchasePrice, no FIFO allocation
            const serviceCost = new Decimal(product.purchasePrice);
            allSaleDetails.push({
              purchaseDetailId: null,
              productId: item.productId,
              costPrice: serviceCost.toDecimalPlaces(2).toNumber(),
              sellPrice: sellPrice.toNumber(),
              quantity: qty.toNumber(),
              discountPct: discountPct.toNumber(),
              taxPct: taxPct.toNumber(),
              commission: new Decimal(product.commission || 0)
                .mul(qty)
                .toDecimalPlaces(2)
                .toNumber(),
              isPromo,
            });
            continue; // skip to next item
          }

          // E2: Attempt packaging conversion if stock insufficient
          const currentProduct = await tx.product.findUnique({
            where: { id: item.productId },
            select: { stockActual: true },
          });
          if (currentProduct && new Decimal(currentProduct.stockActual).lt(qty)) {
            await this.packagingService.convertPackaging(tx, item.productId, qty);
          }

          // FIFO consumption
          const fifoResult = await this.fifoService.consumeFifo(
            tx,
            item.productId,
            qty,
          );

          // Calculate line subtotal
          let lineTotal = sellPrice.mul(qty);
          if (discountPct.gt(0)) {
            lineTotal = lineTotal.mul(
              new Decimal(1).minus(discountPct.div(100)),
            );
          }
          if (taxPct.gt(0)) {
            lineTotal = lineTotal.mul(
              new Decimal(1).plus(taxPct.div(100)),
            );
          }
          subtotal = subtotal.plus(lineTotal);

          // A8: Commission — VB6: commission is always product.commission * qty
          // regardless of promo status (MdlPenjualan.bas lines 162-174)
          let isPromo = item.isPromo ?? false;

          if (isPromo) {
            // Validate against Promotion table — promo only marks for point calc
            const promo = await tx.promotion.findFirst({
              where: {
                productId: item.productId,
                isActive: true,
                startDate: { lte: saleDate },
                endDate: { gte: saleDate },
              },
            });
            if (!promo) {
              isPromo = false; // no valid promo, reset flag
            }
          }

          // Create sale_details (one per FIFO allocation)
          for (const alloc of fifoResult.allocations) {
            allSaleDetails.push({
              purchaseDetailId: alloc.purchaseDetailId,
              productId: item.productId,
              costPrice: alloc.costPrice.toDecimalPlaces(2).toNumber(),
              sellPrice: sellPrice.toNumber(),
              quantity: alloc.quantity.toNumber(),
              discountPct: discountPct.toNumber(),
              taxPct: taxPct.toNumber(),
              commission: product
                ? new Decimal(product.commission || 0)
                    .mul(alloc.quantity)
                    .toDecimalPlaces(2)
                    .toNumber()
                : 0,
              isPromo,
            });
          }

          // E1: stockActual is reconciled by consumeFifo (FIFO sums)
        }

        // Apply header-level discount
        let total = subtotal;
        if (headerDiscount.gt(0)) {
          total = total.mul(
            new Decimal(1).minus(headerDiscount.div(100)),
          );
        }
        // Apply header-level tax
        if (headerTaxRate.gt(0)) {
          total = total.mul(
            new Decimal(1).plus(headerTaxRate.div(100)),
          );
        }

        // A1: Settlement based on effective payment vs total
        // Non-kredit payments (tunai, card, transfer) pay full amount
        // Kredit: only downPayment is paid upfront
        const nonKredit = ['tunai', 'credit_card', 'debit_card', 'transfer'];
        const effectivePayment = nonKredit.includes(dto.paymentType)
          ? total // full payment
          : downPayment; // only DP for kredit
        const settlement = total.minus(effectivePayment).lte(0) ? 'lunas' : 'belum_lunas';

        // B11: Compose notes — VB6: MdlPenjualan.bas lines 58-73
        // credit_card/debit_card: CardNo/BankName/Notes
        // transfer: BankName/Notes
        // tunai: Notes only (no AR tag)
        let composedNotes = dto.notes ?? null;
        if (['credit_card', 'debit_card'].includes(dto.paymentType)) {
          const parts = [dto.cardNumber, dto.bankName, dto.notes].filter(Boolean);
          composedNotes = parts.join('/') || null;
        } else if (dto.paymentType === 'transfer') {
          const parts = [dto.bankName, dto.notes].filter(Boolean);
          composedNotes = parts.join('/') || null;
        }

        // Create sale header
        const header = await tx.saleHeader.create({
          data: {
            invoiceNumber,
            saleDate,
            paymentType: dto.paymentType,
            customerId: dto.customerId ?? null,
            salesmanId: dto.salesmanId ?? null,
            subtotal: subtotal.toDecimalPlaces(2).toNumber(),
            total: total.toDecimalPlaces(2).toNumber(),
            downPayment: downPayment.toDecimalPlaces(2).toNumber(),
            settlement,
            dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
            operator,
            taxRate: headerTaxRate.toDecimalPlaces(2).toNumber(),
            discount: headerDiscount.toDecimalPlaces(2).toNumber(),
            commission: salesmanCommissionRate.toDecimalPlaces(2).toNumber(),
            cardNumber: dto.cardNumber ?? null,
            totalPaid: effectivePayment.toDecimalPlaces(2).toNumber(),
            notes: composedNotes,
          },
        });

        // Create sale details
        for (const detail of allSaleDetails) {
          await tx.saleDetail.create({
            data: {
              saleHeaderId: header.id,
              ...detail,
            },
          });
        }

        // Update customer if specified
        if (dto.customerId) {
          await tx.customer.update({
            where: { id: dto.customerId },
            data: {
              totalPurchases: {
                increment: total.toDecimalPlaces(2).toNumber(),
              },
            },
          });
          // A1: SUM-based AR recalculation (VB6 alignment)
          await recalculateCustomerAr(tx, dto.customerId);
        }

        // A2: Auto Kas posting — VB6: MdlPenjualan.bas lines 237-251
        // Only kredit with DP posts kas masuk for DP amount
        // Only tunai posts kas masuk for total amount
        // credit_card/debit_card/transfer do NOT post to cash book
        if (dto.paymentType === 'kredit' && downPayment.gt(0)) {
          await this.financeService.createCashEntryInTx(tx, {
            date: saleDate,
            direction: 'masuk',
            amount: downPayment.toDecimalPlaces(2).toNumber(),
            description: `Uang muka dari ${invoiceNumber}`,
            operator,
            referenceType: 'sale',
            referenceId: header.id,
          });
        }
        if (dto.paymentType === 'tunai') {
          await this.financeService.createCashEntryInTx(tx, {
            date: saleDate,
            direction: 'masuk',
            amount: total.toDecimalPlaces(2).toNumber(),
            description: `Penjualan dari ${invoiceNumber}`,
            operator,
            referenceType: 'sale',
            referenceId: header.id,
          });
        }

        // A3: Loyalty points
        if (dto.customerId) {
          const detailTotals: Array<{ productId: string; total: number; quantity: number }> = [];
          for (const item of dto.items) {
            const loyaltyResolvedPrice = priceOverrides.get(item.productId);
            const loyaltySellPrice = loyaltyResolvedPrice ? loyaltyResolvedPrice.price : new Decimal(item.sellPrice ?? 0);
            let lineTotal = loyaltySellPrice.mul(new Decimal(item.quantity));
            // DEV-CUST-03: Apply customer defaultDiscount in loyalty calculation too
            const effDiscLoyalty = (item.discountPct && item.discountPct > 0)
              ? new Decimal(item.discountPct)
              : customerDefaultDiscount;
            if (effDiscLoyalty.gt(0)) {
              lineTotal = lineTotal.mul(new Decimal(1).minus(effDiscLoyalty.div(100)));
            }
            detailTotals.push({ productId: item.productId, total: lineTotal.toNumber(), quantity: item.quantity });
          }
          const pointsEarned = await this.loyaltyService.calculatePointsForSale(
            tx,
            dto.customerId,
            detailTotals,
            saleDate,
            dto.paymentType,
            this.settingsService,
          );
          if (pointsEarned > 0) {
            await tx.saleHeader.update({
              where: { id: header.id },
              data: { pointsEarned },
            });
          }
        }

        // DEV-P0-01: AR consolidation — roll unpaid invoices into this sale
        if (dto.consolidateAr === true && dto.customerId) {
          const unpaidInvoices = await tx.saleHeader.findMany({
            where: {
              customerId: dto.customerId,
              settlement: 'belum_lunas',
              id: { not: header.id },
            },
            select: { id: true, total: true, totalPaid: true, invoiceNumber: true },
          });

          for (const inv of unpaidInvoices) {
            const remaining = new Decimal(inv.total).minus(new Decimal(inv.totalPaid));
            if (remaining.lte(0)) continue;

            // Create ReceivablePayment to mark old invoice as paid
            await tx.receivablePayment.create({
              data: {
                receiptNumber: invoiceNumber,
                saleHeaderId: inv.id,
                paymentDate: saleDate,
                amount: remaining.toDecimalPlaces(2).toNumber(),
                paymentMethod: 'consolidation',
                operator,
              },
            });

            // Mark old invoice as lunas
            await tx.saleHeader.update({
              where: { id: inv.id },
              data: {
                settlement: 'lunas',
                totalPaid: new Decimal(inv.total).toDecimalPlaces(2).toNumber(),
              },
            });
          }

          // Recalculate customer AR
          await recalculateCustomerAr(tx, dto.customerId);
        }

        this.logger.log(
          `Penjualan ${invoiceNumber} berhasil dibuat oleh ${operator} — total: ${total.toDecimalPlaces(2)}`,
        );

        // Return created sale with details
        return tx.saleHeader.findUnique({
          where: { id: header.id },
          include: {
            customer: {
              select: { id: true, code: true, name: true },
            },
            salesman: {
              select: { id: true, code: true, name: true },
            },
            details: {
              include: {
                product: {
                  select: {
                    id: true,
                    code: true,
                    name: true,
                    unit: true,
                  },
                },
              },
              orderBy: { createdAt: 'asc' },
            },
          },
        });
      },
      { timeout: 15000 },
    );
  }

  // ====================================================================
  // findAll — paginated list with search/filter
  // ====================================================================

  async findAll(query: QuerySaleDto): Promise<PaginatedResult<any>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.SaleHeaderWhereInput = {};

    if (query.search) {
      where.invoiceNumber = {
        contains: query.search,
        mode: 'insensitive',
      };
    }
    if (query.customerId) {
      where.customerId = query.customerId;
    }
    if (query.salesmanId) {
      where.salesmanId = query.salesmanId;
    }
    if (query.paymentType) {
      where.paymentType = query.paymentType;
    }
    if (query.settlement) {
      where.settlement = query.settlement;
    }
    if (query.dateFrom || query.dateTo) {
      where.saleDate = {};
      if (query.dateFrom) {
        where.saleDate.gte = new Date(query.dateFrom);
      }
      if (query.dateTo) {
        where.saleDate.lte = new Date(query.dateTo);
      }
    }

    const sortBy = query.sortBy ?? 'saleDate';
    const sortOrder = query.sortOrder ?? 'desc';
    const orderBy: Prisma.SaleHeaderOrderByWithRelationInput = {
      [sortBy]: sortOrder,
    };

    const [data, total] = await Promise.all([
      this.prisma.saleHeader.findMany({
        where,
        orderBy,
        skip,
        take: limit,
        include: {
          customer: {
            select: { id: true, code: true, name: true },
          },
          salesman: {
            select: { id: true, code: true, name: true },
          },
          _count: { select: { details: true } },
        },
      }),
      this.prisma.saleHeader.count({ where }),
    ]);

    return {
      data,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  // ====================================================================
  // findOne — single sale with FIFO traceability
  // ====================================================================

  async findOne(id: string) {
    const sale = await this.prisma.saleHeader.findUnique({
      where: { id },
      include: {
        customer: {
          select: {
            id: true,
            code: true,
            name: true,
            address: true,
            phone: true,
          },
        },
        salesman: {
          select: { id: true, code: true, name: true },
        },
        details: {
          include: {
            product: {
              select: {
                id: true,
                code: true,
                name: true,
                unit: true,
                barcode: true,
              },
            },
            purchaseDetail: {
              select: {
                id: true,
                purchasePrice: true,
                discount1: true,
                discount2: true,
                discount3: true,
                discount4: true,
                purchaseHeader: {
                  select: { invoiceNumber: true },
                },
              },
            },
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!sale) {
      throw new NotFoundException(
        `Penjualan dengan ID ${id} tidak ditemukan`,
      );
    }

    return sale;
  }

  // ====================================================================
  // cancel — FIFO reversal + stock restore + customer balance
  // ====================================================================

  async cancel(id: string, operator: string, reason: string) {
    const sale = await this.prisma.saleHeader.findUnique({
      where: { id },
      include: {
        details: true,
        saleReturns: { select: { id: true } },
        receivablePayments: { select: { id: true } },
        invoiceCancellations: { select: { id: true } },
      },
    });

    if (!sale) {
      throw new NotFoundException(
        `Penjualan dengan ID ${id} tidak ditemukan`,
      );
    }

    if (sale.invoiceCancellations.length > 0) {
      throw new BadRequestException(
        'Faktur sudah dibatalkan sebelumnya',
      );
    }
    if (sale.saleReturns.length > 0) {
      throw new BadRequestException(
        'Faktur sudah memiliki retur, tidak bisa dibatalkan',
      );
    }
    return this.prisma.$transaction(
      async (tx) => {
        // DEV-P0-05: Force-delete AR payments + their kas entries before FIFO reversal
        // VB6: FrmPenjualan.frm:6022-6049 — cancellation removes ALL payments
        if (sale.receivablePayments.length > 0) {
          const paymentIds = sale.receivablePayments.map((p) => p.id);
          // 1. Delete kas entries linked to AR payments
          await tx.cashTransaction.deleteMany({
            where: { referenceType: 'receivable_payment', referenceId: { in: paymentIds } },
          });
          // 2. Delete the AR payments themselves
          await tx.receivablePayment.deleteMany({
            where: { saleHeaderId: sale.id },
          });
        }

        // Reverse FIFO for each detail
        for (const detail of sale.details) {
          if (detail.purchaseDetailId) {
            await this.fifoService.reverseFifo(
              tx,
              detail.purchaseDetailId,
              new Decimal(detail.quantity),
            );
          }
          // E1: stockActual is reconciled by reverseFifo (FIFO sums)
        }

        // Reduce customer totalPurchases and recalculate AR
        if (sale.customerId) {
          await tx.customer.update({
            where: { id: sale.customerId },
            data: {
              totalPurchases: { decrement: Number(sale.total) },
            },
          });
          // A1: SUM-based AR recalculation (VB6 alignment)
          await recalculateCustomerAr(tx, sale.customerId);
        }

        // Snapshot cancelled items for audit trail (VB6: Pembatalan_Faktur stores per-item)
        const cancelledItems = sale.details.map((d) => ({
          productId: d.productId,
          quantity: Number(d.quantity),
          costPrice: Number(d.costPrice),
          sellPrice: Number(d.sellPrice),
          discountPct: Number(d.discountPct),
        }));

        // Create cancellation record (keeps sale header for audit trail)
        const cancellationNo = `BTL-${sale.invoiceNumber}`;
        await tx.invoiceCancellation.create({
          data: {
            cancellationNo,
            saleHeaderId: sale.id,
            reason,
            operator,
            cancelledItems,
          },
        });

        // VB6: FrmPenjualan.frm line 6065 — delete all kas records for this invoice
        await tx.cashTransaction.deleteMany({
          where: { referenceType: 'sale', referenceId: sale.id },
        });

        this.logger.log(
          `Penjualan ${sale.invoiceNumber} dibatalkan oleh ${operator}: ${reason}`,
        );

        return {
          message: `Faktur ${sale.invoiceNumber} berhasil dibatalkan`,
          cancellationNo,
        };
      },
      { timeout: 15000 },
    );
  }

  // ====================================================================
  // generateInvoiceNumber — FJ-YYMMDDNNNN (VB6: 2-digit year, no extra hyphen)
  // ====================================================================

  private async generateInvoiceNumber(
    tx: any,
    saleDate: Date,
  ): Promise<string> {
    const dateStr = saleDate.toISOString().slice(2, 10).replace(/-/g, '');
    // A6: Configurable invoice prefix
    const prefixSetting = await this.settingsService.getValue('prefix_sale_invoice', 'FJ');
    const prefix = `${prefixSetting}-${dateStr}`;

    const lastSale = await tx.saleHeader.findFirst({
      where: {
        invoiceNumber: { startsWith: prefix },
      },
      orderBy: { invoiceNumber: 'desc' },
      select: { invoiceNumber: true },
    });

    let seq = 1;
    if (lastSale) {
      const lastSeq = parseInt(
        lastSale.invoiceNumber.slice(-4) || '0',
        10,
      );
      seq = lastSeq + 1;
    }

    return `${prefix}${seq.toString().padStart(4, '0')}`;
  }
}
