import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import Decimal from 'decimal.js';
import { PrismaService } from '../../prisma/prisma.service';
import { FifoService } from '../sales/fifo.service';
import { FinanceService } from '../finance/finance.service';
import { CreateSaleReturnDto } from './dto/create-sale-return.dto';
import { CreatePurchaseReturnDto } from './dto/create-purchase-return.dto';
import { QueryReturnDto } from './dto/query-return.dto';
import {
  recalculateCustomerAr,
  recalculateSupplierAp,
} from '../../common/helpers/balance-recalculation.helper';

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
export class ReturnsService {
  private readonly logger = new Logger(ReturnsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly fifoService: FifoService,
    private readonly financeService: FinanceService,
  ) {}

  // ====================================================================
  // createSaleReturn — return items from a sale, reverse FIFO
  // ====================================================================

  async createSaleReturn(dto: CreateSaleReturnDto, operator: string) {
    // RET-03: Date validation — VB6: FrmReturPenjualan.frm:922-946
    const returnDate = new Date(dto.returnDate);
    const today = new Date();
    today.setHours(23, 59, 59, 999);
    if (returnDate > today) {
      throw new BadRequestException('Tanggal retur tidak boleh lebih dari hari ini');
    }

    // Fix 13: Non-invoice sale return mode — VB6: FrmReturPenjualan.frm lines 1355-1575
    if (!dto.saleHeaderId) {
      return this.createNonInvoiceSaleReturn(dto, operator);
    }

    // Validate sale exists and is not cancelled
    const sale = await this.prisma.saleHeader.findUnique({
      where: { id: dto.saleHeaderId },
      include: {
        details: {
          where: { productId: dto.productId },
          orderBy: { createdAt: 'asc' }, // B7: Forward order — matches original FIFO consumption
        },
        invoiceCancellations: { select: { id: true } },
      },
    });

    if (!sale) {
      throw new NotFoundException(
        `Penjualan dengan ID ${dto.saleHeaderId} tidak ditemukan`,
      );
    }

    if (sale.invoiceCancellations.length > 0) {
      throw new BadRequestException(
        'Faktur sudah dibatalkan, tidak bisa diretur',
      );
    }

    // RET-03: Return date must not be before sale date
    if (returnDate < new Date(sale.saleDate)) {
      throw new BadRequestException(
        'Tanggal retur tidak boleh lebih kecil dari tanggal faktur penjualan',
      );
    }

    // Check the product was in this sale
    if (sale.details.length === 0) {
      throw new BadRequestException(
        `Produk dengan ID ${dto.productId} tidak ada dalam faktur ini`,
      );
    }

    // Calculate total sold for this product
    const totalSold = sale.details.reduce(
      (sum, d) => sum.plus(new Decimal(d.quantity)),
      new Decimal(0),
    );

    // Calculate already returned for this sale + product
    const existingReturns = await this.prisma.saleReturn.aggregate({
      where: {
        saleHeaderId: dto.saleHeaderId,
        productId: dto.productId,
      },
      _sum: { quantity: true },
    });
    const alreadyReturned = new Decimal(
      existingReturns._sum.quantity ?? 0,
    );

    const returnQty = new Decimal(dto.quantity);
    if (alreadyReturned.plus(returnQty).gt(totalSold)) {
      throw new BadRequestException(
        `Jumlah retur (${returnQty}) melebihi sisa yang bisa diretur (${totalSold.minus(alreadyReturned)})`,
      );
    }

    return this.prisma.$transaction(
      async (tx) => {
        // Reverse FIFO: distribute return qty across sale_details (LIFO)
        let remainingToReturn = new Decimal(dto.quantity);
        let primaryPurchaseDetailId: string | null = null;
        let totalCostReturned = new Decimal(0);

        for (const detail of sale.details) {
          if (remainingToReturn.lte(0)) break;

          const detailQty = new Decimal(detail.quantity);
          const toReturn = Decimal.min(detailQty, remainingToReturn);

          if (detail.purchaseDetailId) {
            await this.fifoService.reverseFifo(
              tx,
              detail.purchaseDetailId,
              toReturn,
            );
            if (!primaryPurchaseDetailId) {
              primaryPurchaseDetailId = detail.purchaseDetailId;
            }
          }

          totalCostReturned = totalCostReturned.plus(
            new Decimal(detail.costPrice).mul(toReturn),
          );
          remainingToReturn = remainingToReturn.minus(toReturn);
        }

        // Use sell price from the first matching detail
        const sellPrice = new Decimal(sale.details[0].sellPrice);
        const discountPct = new Decimal(sale.details[0].discountPct);
        const taxPct = new Decimal(sale.details[0].taxPct);
        let returnValue = sellPrice.mul(returnQty);
        if (discountPct.gt(0)) {
          returnValue = returnValue.mul(
            new Decimal(1).minus(discountPct.div(100)),
          );
        }
        // DEV-SRET-08: Include PPN tax in return value (VB6 includes tax)
        if (taxPct.gt(0)) {
          returnValue = returnValue.mul(
            new Decimal(1).plus(taxPct.div(100)),
          );
        }

        // Generate return number
        const returnNumber = await this.generateReturnNumber(
          tx,
          'RJ',
          new Date(dto.returnDate),
        );

        // Create sale return record
        const saleReturn = await tx.saleReturn.create({
          data: {
            returnNumber,
            ...(dto.saleHeaderId ? { saleHeaderId: dto.saleHeaderId } : {}),
            returnDate: new Date(dto.returnDate),
            productId: dto.productId,
            quantity: returnQty.toNumber(),
            sellPrice: sellPrice.toNumber(),
            costPrice: totalCostReturned
              .div(returnQty)
              .toDecimalPlaces(2)
              .toNumber(),
            returnValue: returnValue.toDecimalPlaces(2).toNumber(),
            purchaseDetailId: primaryPurchaseDetailId,
            operator,
          } as Prisma.SaleReturnUncheckedCreateInput,
          include: {
            product: {
              select: { id: true, code: true, name: true, unit: true },
            },
          },
        });

        // DEV-SRET-05: Track return qty on sale detail
        await tx.$executeRaw`
          UPDATE sale_details
          SET return_qty = return_qty + ${returnQty.toNumber()}::int
          WHERE sale_header_id = ${dto.saleHeaderId}::uuid
            AND product_id = ${dto.productId}::uuid
        `;

        // E1: stockActual is reconciled by reverseFifo (FIFO sums)

        // Fix 3: Update sale header totals (VB6 FrmReturPenjualan lines 1488-1519)
        // Reduce Nilai_Penjualan (total) by return value
        await tx.saleHeader.update({
          where: { id: dto.saleHeaderId },
          data: {
            total: { decrement: returnValue.toDecimalPlaces(2).toNumber() },
          },
        });

        // Re-evaluate settlement: if totalPaid >= new total, set to lunas
        const updatedSale = await tx.saleHeader.findUnique({
          where: { id: dto.saleHeaderId },
          select: { total: true, downPayment: true, paymentType: true, invoiceNumber: true },
        });

        if (updatedSale) {
          const totalPayments = await tx.receivablePayment.aggregate({
            where: { saleHeaderId: dto.saleHeaderId },
            _sum: { amount: true },
          });
          const totalPaid = new Decimal(updatedSale.downPayment || 0).plus(
            new Decimal(totalPayments._sum.amount || 0),
          );
          if (totalPaid.gte(new Decimal(updatedSale.total))) {
            await tx.saleHeader.update({
              where: { id: dto.saleHeaderId },
              data: { settlement: 'lunas' },
            });
          }
        }

        // Fix 4: Cash refund for tunai sales (VB6 FrmReturPenjualan line 1533)
        // Insert a Kas Keluar entry when original sale was tunai
        if (sale.paymentType === 'tunai') {
          await tx.cashTransaction.create({
            data: {
              transactionDate: new Date(dto.returnDate),
              direction: 'keluar',
              amount: returnValue.toDecimalPlaces(2).toNumber(),
              description: `Retur penjualan ${returnNumber} dari faktur ${sale.invoiceNumber}`,
              operator,
              referenceType: 'sale_return',
              referenceId: saleReturn.id,
            },
          });
        }

        // Update customer balances if sale had a customer
        if (sale.customerId) {
          await tx.customer.update({
            where: { id: sale.customerId },
            data: {
              totalPurchases: {
                decrement: returnValue.toDecimalPlaces(2).toNumber(),
              },
            },
          });
          // A1: SUM-based AR recalculation (VB6 alignment)
          await recalculateCustomerAr(tx, sale.customerId);

          // Fix 28: Reverse earned points proportionally on sale return
          // VB6: FrmReturPenjualan.frm:1447-1451
          // DEV-005: Only deduct points if dto.deductPoints !== false (default true)
          const salePointsEarned = new Decimal(sale.pointsEarned);
          if (salePointsEarned.gt(0) && dto.deductPoints !== false) {
            // Get total quantity across ALL products in this sale
            const allDetails = await tx.saleDetail.findMany({
              where: { saleHeaderId: dto.saleHeaderId },
              select: { quantity: true },
            });
            const totalQtyAllProducts = allDetails.reduce(
              (sum, d) => sum.plus(new Decimal(d.quantity)),
              new Decimal(0),
            );

            if (totalQtyAllProducts.gt(0)) {
              // Points to reverse = floor(pointsEarned * returnQty / totalQty)
              const pointsToReverse = Math.floor(
                salePointsEarned.mul(returnQty).div(totalQtyAllProducts).toNumber(),
              );

              if (pointsToReverse > 0) {
                // Get current point balance — clamp to 0 (don't go negative)
                const pointBalance = await tx.pointBalance.findUnique({
                  where: { customerId: sale.customerId! },
                });

                if (pointBalance) {
                  const currentBalance = new Decimal(pointBalance.balance);
                  const actualDeduction = Math.min(pointsToReverse, currentBalance.toNumber());

                  if (actualDeduction > 0) {
                    await tx.pointBalance.update({
                      where: { customerId: sale.customerId! },
                      data: { balance: { decrement: actualDeduction } },
                    });

                    this.logger.log(
                      `Fix 28: Reversed ${actualDeduction} points for customer ${sale.customerId} on return ${returnNumber}`,
                    );
                  }
                }
              }
            }
          }
        }

        // Fix 29: Overpayment refund for kredit returns
        // VB6: Issues kas keluar when kredit sale return causes overpayment
        if (sale.paymentType === 'kredit' && sale.customerId && updatedSale) {
          // updatedSale.total is already the post-return total (decremented at line 177 above)
          const postReturnTotal = new Decimal(updatedSale.total.toString());
          // Get totalPaid = downPayment + SUM(receivablePayments)
          const arPayments = await tx.receivablePayment.aggregate({
            where: { saleHeaderId: dto.saleHeaderId },
            _sum: { amount: true },
          });
          const totalPaid = new Decimal(updatedSale.downPayment?.toString() ?? '0').plus(
            new Decimal(arPayments._sum.amount?.toString() ?? '0'),
          );

          if (totalPaid.gt(postReturnTotal) && postReturnTotal.gte(0)) {
            const overpayment = totalPaid.minus(postReturnTotal).toDecimalPlaces(2);
            if (overpayment.gt(0)) {
              await this.financeService.createCashEntryInTx(tx, {
                date: new Date(dto.returnDate),
                direction: 'keluar',
                amount: overpayment.toNumber(),
                description: `Refund kelebihan bayar retur ${returnNumber} dari faktur ${sale.invoiceNumber}`,
                operator,
                referenceType: 'sale_return_refund',
                referenceId: saleReturn.id,
              });

              this.logger.log(
                `Fix 29: Overpayment refund Rp ${overpayment} for kredit return ${returnNumber}`,
              );
            }
          }
        }

        this.logger.log(
          `Retur penjualan ${returnNumber} dibuat oleh ${operator} — ${returnQty} unit`,
        );

        return saleReturn;
      },
      { timeout: 15000 },
    );
  }

  // ====================================================================
  // createNonInvoiceSaleReturn — VB6: FrmReturPenjualan.frm lines 1355-1575
  // ====================================================================

  private async createNonInvoiceSaleReturn(
    dto: CreateSaleReturnDto,
    operator: string,
  ) {
    if (!dto.customerId) {
      throw new BadRequestException(
        'Customer harus dipilih untuk retur tanpa faktur penjualan',
      );
    }
    if (!dto.productId || !dto.quantity) {
      throw new BadRequestException(
        'Produk dan jumlah harus diisi untuk retur tanpa faktur',
      );
    }

    const customer = await this.prisma.customer.findUnique({
      where: { id: dto.customerId },
      select: { id: true, code: true, name: true, depositBalance: true },
    });
    if (!customer) {
      throw new NotFoundException(
        `Pelanggan dengan ID ${dto.customerId} tidak ditemukan`,
      );
    }

    const product = await this.prisma.product.findUnique({
      where: { id: dto.productId },
      select: {
        id: true,
        code: true,
        name: true,
        unit: true,
        costPrice: true,
        isService: true,
        prices: {
          where: { priceLevel: 1 },
          select: { sellPrice: true },
        },
      },
    });
    if (!product) {
      throw new NotFoundException(
        `Produk dengan ID ${dto.productId} tidak ditemukan`,
      );
    }

    // DEV-010: Service items cannot be returned (no physical stock to restore)
    if (product.isService) {
      throw new BadRequestException(
        'Barang jasa tidak dapat diretur',
      );
    }

    const returnQty = new Decimal(dto.quantity);
    const costPrice = new Decimal(product.costPrice);
    const sellPrice =
      product.prices.length > 0
        ? new Decimal(product.prices[0].sellPrice)
        : costPrice;
    const returnValue = sellPrice.mul(returnQty).toDecimalPlaces(2);
    const returnMode = dto.returnMode ?? 'cash';
    const returnDate = new Date(dto.returnDate);

    return this.prisma.$transaction(
      async (tx) => {
        // Generate return number
        const returnNumber = await this.generateReturnNumber(
          tx,
          'RJ',
          returnDate,
        );

        // Create SaleReturn record with saleHeaderId = null (non-invoice)
        const saleReturn = await tx.saleReturn.create({
          data: {
            returnNumber,
            returnDate,
            productId: dto.productId,
            quantity: returnQty.toNumber(),
            sellPrice: sellPrice.toNumber(),
            costPrice: costPrice.toNumber(),
            returnValue: returnValue.toNumber(),
            operator,
          } as Prisma.SaleReturnUncheckedCreateInput,
          include: {
            product: {
              select: { id: true, code: true, name: true, unit: true },
            },
          },
        });

        // Create a new FIFO batch (PurchaseDetail) to restock the returned items
        const returnDateStr = returnDate.toISOString().slice(0, 10);
        await tx.$executeRaw`
          INSERT INTO purchase_details (
            id, product_id, purchase_header_id, purchase_price,
            quantity, remaining,
            discount_1, discount_2, discount_3, discount_4,
            tax_pct, origin_tax_pct,
            purchase_date, purchase_time,
            origin, is_validated, created_at
          ) VALUES (
            gen_random_uuid(), ${dto.productId}::uuid, NULL, ${costPrice.toNumber()},
            ${returnQty.toNumber()}, ${returnQty.toNumber()},
            0, 0, 0, 0,
            0, 0,
            ${returnDateStr}::date, now()::time,
            'return', false, NOW()
          )
        `;

        // Reconcile stock from FIFO sums
        const stockSum = await tx.$queryRaw`
          SELECT COALESCE(SUM(remaining), 0) as total
          FROM purchase_details
          WHERE product_id = ${dto.productId}::uuid AND remaining > 0 AND is_validated = false
        `;
        await tx.product.update({
          where: { id: dto.productId },
          data: {
            stockActual: Number((stockSum as any[])[0]?.total ?? 0),
          },
        });

        // Handle return mode
        if (returnMode === 'cash') {
          // Create kas keluar (cash refund)
          await this.financeService.createCashEntryInTx(tx, {
            date: returnDate,
            direction: 'keluar',
            amount: returnValue.toNumber(),
            description: `Retur penjualan non-faktur ${returnNumber} - ${customer.name}`,
            operator,
            referenceType: 'sale_return',
            referenceId: saleReturn.id,
          });
        } else if (returnMode === 'points') {
          // Deduct points from PointBalance
          const pointBalance = await tx.pointBalance.findUnique({
            where: { customerId: dto.customerId! },
          });
          if (!pointBalance) {
            throw new BadRequestException(
              'Pelanggan tidak memiliki saldo poin',
            );
          }
          const currentBalance = new Decimal(pointBalance.balance);
          if (currentBalance.lt(returnValue)) {
            throw new BadRequestException(
              `Saldo poin tidak cukup (saldo: ${currentBalance}, dibutuhkan: ${returnValue})`,
            );
          }
          await tx.pointBalance.update({
            where: { customerId: dto.customerId! },
            data: { balance: { decrement: returnValue.toNumber() } },
          });
        } else if (returnMode === 'deposit') {
          // Credit customer deposit
          // Generate deposit receipt number
          const depositDateStr = returnDate
            .toISOString()
            .slice(2, 10)
            .replace(/-/g, '');
          const depositPrefix = `DP-${depositDateStr}`;
          const lastDeposit = await tx.customerDeposit.findFirst({
            where: { receiptNumber: { startsWith: depositPrefix } },
            orderBy: { receiptNumber: 'desc' },
            select: { receiptNumber: true },
          });
          let depositSeq = 1;
          if (lastDeposit) {
            const lastSeq = parseInt(
              lastDeposit.receiptNumber.slice(-4) || '0',
              10,
            );
            depositSeq = lastSeq + 1;
          }
          const depositReceiptNumber = `${depositPrefix}${depositSeq.toString().padStart(4, '0')}`;

          await tx.customerDeposit.create({
            data: {
              receiptNumber: depositReceiptNumber,
              depositDate: returnDate,
              customerId: dto.customerId!,
              creditAmount: returnValue.toNumber(),
              debitAmount: 0,
              source: `Retur penjualan non-faktur ${returnNumber}`,
              operator,
              notes: `Auto-credit dari retur penjualan ${returnNumber}`,
            },
          });
          await tx.customer.update({
            where: { id: dto.customerId! },
            data: {
              depositBalance: { increment: returnValue.toNumber() },
            },
          });
        }

        this.logger.log(
          `Retur penjualan non-faktur ${returnNumber} dibuat oleh ${operator} — ${returnQty} unit (mode: ${returnMode})`,
        );

        return saleReturn;
      },
      { timeout: 15000 },
    );
  }

  // ====================================================================
  // createPurchaseReturn — return items to supplier
  // ====================================================================

  async createPurchaseReturn(
    dto: CreatePurchaseReturnDto,
    operator: string,
  ) {
    // RET-04: Date validation — VB6: FrmReturPembelian.frm
    const purchReturnDate = new Date(dto.returnDate);
    const todayPr = new Date();
    todayPr.setHours(23, 59, 59, 999);
    if (purchReturnDate > todayPr) {
      throw new BadRequestException('Tanggal retur tidak boleh lebih dari hari ini');
    }

    // D1: Non-invoice purchase return
    if (!dto.purchaseHeaderId) {
      // Must have supplierId for non-invoice returns
      if (!dto.supplierId) {
        throw new BadRequestException(
          'Supplier harus dipilih untuk retur tanpa faktur pembelian',
        );
      }

      const supplier = await this.prisma.supplier.findUnique({
        where: { id: dto.supplierId },
        select: { id: true, code: true, name: true },
      });
      if (!supplier) {
        throw new NotFoundException(`Supplier dengan ID ${dto.supplierId} tidak ditemukan`);
      }

      const product = await this.prisma.product.findUnique({
        where: { id: dto.productId },
        select: { id: true, code: true, name: true, unit: true, purchasePrice: true },
      });
      if (!product) {
        throw new NotFoundException(`Produk dengan ID ${dto.productId} tidak ditemukan`);
      }

      const returnQty = new Decimal(dto.quantity);
      const purchasePrice = new Decimal(dto.purchasePrice ?? product.purchasePrice);
      const returnValue = purchasePrice.mul(returnQty).toDecimalPlaces(2);

      // DEV-PRET-01: Validate FIFO stock before non-invoice return
      const availableStock = await this.prisma.$queryRaw`
        SELECT COALESCE(SUM(remaining), 0) as total
        FROM purchase_details
        WHERE product_id = ${dto.productId}::uuid AND remaining > 0 AND is_validated = false
      `;
      const available = new Decimal(Number((availableStock as any[])[0]?.total ?? 0));
      if (available.lt(returnQty)) {
        throw new BadRequestException(
          `Stok FIFO tidak cukup untuk retur. Tersedia: ${available}, diminta: ${returnQty}`,
        );
      }

      return this.prisma.$transaction(async (tx) => {
        const returnNumber = await this.generateReturnNumber(tx, 'RB', new Date(dto.returnDate));

        const purchaseReturn = await tx.purchaseReturn.create({
          data: {
            returnNumber,
            purchaseHeaderId: null,
            returnDate: new Date(dto.returnDate),
            productId: dto.productId,
            supplierId: dto.supplierId!,
            quantity: returnQty.toNumber(),
            purchasePrice: purchasePrice.toNumber(),
            returnValue: returnValue.toNumber(),
            operator,
          } as unknown as Prisma.PurchaseReturnUncheckedCreateInput,
          include: {
            product: { select: { id: true, code: true, name: true, unit: true } },
            supplier: { select: { id: true, code: true, name: true } },
          },
        });

        // Fix 1: Non-invoice purchase return consumes FIFO batches oldest-first
        // (VB6 FrmReturPembelian.frm lines 1261-1290)
        const batches = await tx.$queryRaw`
          SELECT id, remaining, purchase_price, discount_1, discount_2, discount_3, discount_4, tax_pct
          FROM purchase_details
          WHERE product_id = ${dto.productId}::uuid AND remaining > 0 AND is_validated = false
          ORDER BY purchase_date ASC, purchase_time ASC
          FOR UPDATE
        `;

        let remainingToDeduct = new Decimal(returnQty);
        for (const batch of batches as any[]) {
          if (remainingToDeduct.lte(0)) break;
          const batchRemaining = new Decimal(batch.remaining);
          const toDeduct = Decimal.min(batchRemaining, remainingToDeduct);
          await tx.$executeRaw`
            UPDATE purchase_details SET remaining = remaining - ${toDeduct.toNumber()}
            WHERE id = ${batch.id}::uuid
          `;
          remainingToDeduct = remainingToDeduct.minus(toDeduct);
        }

        // Reconcile stock from FIFO sums
        const stockSum = await tx.$queryRaw`
          SELECT COALESCE(SUM(remaining), 0) as total
          FROM purchase_details
          WHERE product_id = ${dto.productId}::uuid AND remaining > 0 AND is_validated = false
        `;
        await tx.product.update({
          where: { id: dto.productId },
          data: { stockActual: Number((stockSum as any[])[0]?.total ?? 0) },
        });

        // Recalculate costPrice (Harga_Modal) from weighted average of remaining batches
        const costCalc = await tx.$queryRaw`
          SELECT COALESCE(
            SUM(remaining * purchase_price
              * (1 - discount_1 / 100)
              * (1 - discount_2 / 100)
              * (1 - discount_3 / 100)
              * (1 - discount_4 / 100)
              * (1 + tax_pct / 100)
            ) / NULLIF(SUM(remaining), 0),
            0
          ) as avg_cost
          FROM purchase_details
          WHERE product_id = ${dto.productId}::uuid AND remaining > 0 AND is_validated = false
        `;
        const newCostPrice = Number((costCalc as any[])[0]?.avg_cost ?? 0);
        await tx.product.update({
          where: { id: dto.productId },
          data: { costPrice: newCostPrice },
        });

        // DEV-PRET-02: NO AP reduction for non-invoice returns
        // VB6 FrmReturPembelian.frm:1298 — AP reduction only happens in Check1.Value=0 block (invoice-based)

        // DEV-PRET-05: Decrement supplier.totalPurchases on return
        await tx.supplier.update({
          where: { id: dto.supplierId! },
          data: { totalPurchases: { decrement: returnValue.toNumber() } },
        });

        this.logger.log(
          `Retur pembelian tanpa faktur ${returnNumber} dibuat oleh ${operator} — ${returnQty} unit`,
        );

        return purchaseReturn;
      }, { timeout: 15000 });
    }

    // Original flow (with purchaseHeaderId)
    // Validate purchase exists
    const purchase = await this.prisma.purchaseHeader.findUnique({
      where: { id: dto.purchaseHeaderId },
      include: {
        details: {
          where: { productId: dto.productId },
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            purchasePrice: true,
            quantity: true,
            remaining: true,
            discount1: true,
            discount2: true,
            discount3: true,
            discount4: true,
            taxPct: true,
            returnQuantity: true,
            createdAt: true,
          },
        },
        supplier: { select: { id: true, code: true, name: true } },
      },
    });

    if (!purchase) {
      throw new NotFoundException(
        `Pembelian dengan ID ${dto.purchaseHeaderId} tidak ditemukan`,
      );
    }

    // RET-04: Return date must not be before purchase date
    if (purchReturnDate < new Date(purchase.purchaseDate)) {
      throw new BadRequestException(
        'Tanggal retur tidak boleh lebih kecil dari tanggal faktur pembelian',
      );
    }

    if (purchase.details.length === 0) {
      throw new BadRequestException(
        `Produk dengan ID ${dto.productId} tidak ada dalam faktur pembelian ini`,
      );
    }

    // RET-09: Skipped — isValidated field is dual-purpose (FIFO availability vs supervisor approval)
    // VB6 FrmReturPembelian.frm:768-775 check deferred until field separation in Phase 5

    // Calculate total purchased for this product
    const totalPurchased = purchase.details.reduce(
      (sum, d) => sum.plus(new Decimal(d.quantity)),
      new Decimal(0),
    );

    // Calculate already returned for this purchase + product
    const existingReturns = await this.prisma.purchaseReturn.aggregate({
      where: {
        purchaseHeaderId: dto.purchaseHeaderId,
        productId: dto.productId,
      },
      _sum: { quantity: true },
    });
    const alreadyReturned = new Decimal(
      existingReturns._sum.quantity ?? 0,
    );

    const returnQty = new Decimal(dto.quantity);
    if (alreadyReturned.plus(returnQty).gt(totalPurchased)) {
      throw new BadRequestException(
        `Jumlah retur (${returnQty}) melebihi sisa yang bisa diretur (${totalPurchased.minus(alreadyReturned)})`,
      );
    }

    return this.prisma.$transaction(
      async (tx) => {
        // Reduce remaining on purchase_details (FIFO queue)
        let remainingToDeduct = new Decimal(dto.quantity);
        const purchasePrice = new Decimal(
          purchase.details[0].purchasePrice,
        );

        for (const detail of purchase.details) {
          if (remainingToDeduct.lte(0)) break;

          const detailRemaining = new Decimal(detail.remaining);
          const toDeduct = Decimal.min(detailRemaining, remainingToDeduct);

          if (toDeduct.gt(0)) {
            await tx.purchaseDetail.update({
              where: { id: detail.id },
              data: {
                remaining: {
                  decrement: toDeduct.toNumber(),
                },
                returnQuantity: {
                  increment: toDeduct.toNumber(),
                },
              },
            });
          }

          remainingToDeduct = remainingToDeduct.minus(toDeduct);
        }

        // DEV-PRET-07: Return value with discounts + tax — VB6: FrmReturPembelian.frm:1251
        // Calculate net price: purchasePrice * (1-d1/100) * (1-d2/100) * (1-d3/100) * (1-d4/100) * (1+taxPct/100)
        const detail0 = purchase.details[0];
        let netPrice = new Decimal(detail0.purchasePrice);
        const discounts = [
          detail0.discount1,
          detail0.discount2,
          detail0.discount3,
          detail0.discount4,
        ];
        for (const d of discounts) {
          if (Number(d) > 0) {
            netPrice = netPrice.mul(
              new Decimal(1).minus(new Decimal(Number(d)).div(100)),
            );
          }
        }
        if (Number(detail0.taxPct) > 0) {
          netPrice = netPrice.mul(
            new Decimal(1).plus(new Decimal(Number(detail0.taxPct)).div(100)),
          );
        }
        const returnValue = netPrice.mul(returnQty).toDecimalPlaces(2);

        // Generate return number
        const returnNumber = await this.generateReturnNumber(
          tx,
          'RB',
          new Date(dto.returnDate),
        );

        // Create purchase return record
        const purchaseReturn = await tx.purchaseReturn.create({
          data: {
            returnNumber,
            purchaseHeaderId: dto.purchaseHeaderId!,
            returnDate: new Date(dto.returnDate),
            productId: dto.productId,
            supplierId: purchase.supplierId,
            quantity: returnQty.toNumber(),
            purchasePrice: purchasePrice.toNumber(),
            returnValue: returnValue.toNumber(),
            operator,
          },
          include: {
            product: {
              select: { id: true, code: true, name: true, unit: true },
            },
            supplier: {
              select: { id: true, code: true, name: true },
            },
          },
        });

        // Fix 5: Reconcile stock from FIFO sums (instead of direct decrement)
        // and recalculate costPrice (VB6 FrmReturPembelian Hitung_Retur lines 1707-1721)
        const stockSum = await tx.$queryRaw`
          SELECT COALESCE(SUM(remaining), 0) as total
          FROM purchase_details
          WHERE product_id = ${dto.productId}::uuid AND remaining > 0 AND is_validated = false
        `;
        await tx.product.update({
          where: { id: dto.productId },
          data: { stockActual: Number((stockSum as any[])[0]?.total ?? 0) },
        });

        // Recalculate costPrice (Harga_Modal) from weighted average of remaining FIFO batches
        const costCalc = await tx.$queryRaw`
          SELECT COALESCE(
            SUM(remaining * purchase_price
              * (1 - discount_1 / 100)
              * (1 - discount_2 / 100)
              * (1 - discount_3 / 100)
              * (1 - discount_4 / 100)
              * (1 + tax_pct / 100)
            ) / NULLIF(SUM(remaining), 0),
            0
          ) as avg_cost
          FROM purchase_details
          WHERE product_id = ${dto.productId}::uuid AND remaining > 0 AND is_validated = false
        `;
        const newCostPrice = Number((costCalc as any[])[0]?.avg_cost ?? 0);
        await tx.product.update({
          where: { id: dto.productId },
          data: { costPrice: newCostPrice },
        });

        // DEV-PRET-04: Update purchase header after return — VB6: FrmReturPembelian
        // Reduce total by returnValue, re-evaluate settlement
        await tx.purchaseHeader.update({
          where: { id: dto.purchaseHeaderId! },
          data: {
            total: { decrement: returnValue.toNumber() },
          },
        });

        // Re-evaluate settlement: if totalPaid >= new total, set to lunas
        const updatedPurchase = await tx.purchaseHeader.findUnique({
          where: { id: dto.purchaseHeaderId! },
          select: { total: true, downPayment: true, purchaseType: true },
        });
        if (updatedPurchase) {
          const totalPayments = await tx.payablePayment.aggregate({
            where: { purchaseHeaderId: dto.purchaseHeaderId! },
            _sum: { amount: true },
          });
          const totalPaid = new Decimal(updatedPurchase.downPayment || 0).plus(
            new Decimal(totalPayments._sum.amount || 0),
          );
          if (totalPaid.gte(new Decimal(updatedPurchase.total))) {
            await tx.purchaseHeader.update({
              where: { id: dto.purchaseHeaderId! },
              data: { settlement: 'lunas' },
            });
          }
        }

        // A2: SUM-based AP recalculation (VB6 alignment)
        if (purchase.purchaseType === 'kredit') {
          await recalculateSupplierAp(tx, purchase.supplierId);
        }

        // DEV-PRET-05: Decrement supplier.totalPurchases on return
        await tx.supplier.update({
          where: { id: purchase.supplierId },
          data: { totalPurchases: { decrement: returnValue.toNumber() } },
        });

        this.logger.log(
          `Retur pembelian ${returnNumber} dibuat oleh ${operator} — ${returnQty} unit`,
        );

        return purchaseReturn;
      },
      { timeout: 15000 },
    );
  }

  // ====================================================================
  // findSaleReturns — paginated list
  // ====================================================================

  async findSaleReturns(
    query: QueryReturnDto,
  ): Promise<PaginatedResult<any>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.SaleReturnWhereInput = {};

    if (query.search) {
      where.returnNumber = {
        contains: query.search,
        mode: 'insensitive',
      };
    }
    if (query.dateFrom || query.dateTo) {
      where.returnDate = {};
      if (query.dateFrom) {
        where.returnDate.gte = new Date(query.dateFrom);
      }
      if (query.dateTo) {
        where.returnDate.lte = new Date(query.dateTo);
      }
    }

    const sortBy = query.sortBy ?? 'createdAt';
    const sortOrder = query.sortOrder ?? 'desc';
    const orderBy: Prisma.SaleReturnOrderByWithRelationInput = {
      [sortBy]: sortOrder,
    };

    const [data, total] = await Promise.all([
      this.prisma.saleReturn.findMany({
        where,
        orderBy,
        skip,
        take: limit,
        include: {
          product: {
            select: { id: true, code: true, name: true, unit: true },
          },
          saleHeader: {
            select: {
              invoiceNumber: true,
              customer: {
                select: { id: true, code: true, name: true },
              },
            },
          },
        },
      }),
      this.prisma.saleReturn.count({ where }),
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
  // findPurchaseReturns — paginated list
  // ====================================================================

  async findPurchaseReturns(
    query: QueryReturnDto,
  ): Promise<PaginatedResult<any>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.PurchaseReturnWhereInput = {};

    if (query.search) {
      where.returnNumber = {
        contains: query.search,
        mode: 'insensitive',
      };
    }
    if (query.dateFrom || query.dateTo) {
      where.returnDate = {};
      if (query.dateFrom) {
        where.returnDate.gte = new Date(query.dateFrom);
      }
      if (query.dateTo) {
        where.returnDate.lte = new Date(query.dateTo);
      }
    }

    const sortBy = query.sortBy ?? 'createdAt';
    const sortOrder = query.sortOrder ?? 'desc';
    const orderBy: Prisma.PurchaseReturnOrderByWithRelationInput = {
      [sortBy]: sortOrder,
    };

    const [data, total] = await Promise.all([
      this.prisma.purchaseReturn.findMany({
        where,
        orderBy,
        skip,
        take: limit,
        include: {
          product: {
            select: { id: true, code: true, name: true, unit: true },
          },
          supplier: {
            select: { id: true, code: true, name: true },
          },
          purchaseHeader: {
            select: { invoiceNumber: true },
          },
        },
      }),
      this.prisma.purchaseReturn.count({ where }),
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
  // deleteSaleReturn — reverse the return effects
  // ====================================================================

  async deleteSaleReturn(id: string) {
    const saleReturn = await this.prisma.saleReturn.findUnique({
      where: { id },
      include: {
        saleHeader: {
          select: {
            id: true,
            customerId: true,
            paymentType: true,
            pointsEarned: true,
          },
        },
      },
    });

    if (!saleReturn) {
      throw new NotFoundException(`Retur penjualan dengan ID ${id} tidak ditemukan`);
    }

    return this.prisma.$transaction(
      async (tx) => {
        const returnQty = new Decimal(saleReturn.quantity);
        const returnValue = new Decimal(saleReturn.returnValue);

        // 1. Reverse FIFO restoration: re-consume the batches that were restored
        if (saleReturn.purchaseDetailId) {
          // The return had restored FIFO — now decrement remaining back
          await tx.purchaseDetail.update({
            where: { id: saleReturn.purchaseDetailId },
            data: { remaining: { decrement: returnQty.toNumber() } },
          });
        }

        // Reconcile stock from FIFO sums
        const product = await tx.product.findUnique({
          where: { id: saleReturn.productId },
          select: { id: true },
        });
        if (product) {
          const stockSum = await tx.$queryRaw`
            SELECT COALESCE(SUM(remaining), 0) as total
            FROM purchase_details
            WHERE product_id = ${saleReturn.productId}::uuid AND remaining > 0 AND is_validated = false
          `;
          await tx.product.update({
            where: { id: saleReturn.productId },
            data: { stockActual: Number((stockSum as any[])[0]?.total ?? 0) },
          });
        }

        // 2. Restore sale header total
        if (saleReturn.saleHeaderId) {
          await tx.saleHeader.update({
            where: { id: saleReturn.saleHeaderId },
            data: { total: { increment: returnValue.toNumber() } },
          });

          // Reverse return_qty on sale details
          await tx.$executeRaw`
            UPDATE sale_details
            SET return_qty = GREATEST(return_qty - ${returnQty.toNumber()}::int, 0)
            WHERE sale_header_id = ${saleReturn.saleHeaderId}::uuid
              AND product_id = ${saleReturn.productId}::uuid
          `;
        }

        // 3. Reverse customer balance changes
        if (saleReturn.saleHeader?.customerId) {
          const customerId = saleReturn.saleHeader.customerId;

          // Restore totalPurchases
          await tx.customer.update({
            where: { id: customerId },
            data: { totalPurchases: { increment: returnValue.toNumber() } },
          });

          // Recalculate AR
          await recalculateCustomerAr(tx, customerId);
        }

        // 4. Delete associated cash transactions
        await tx.cashTransaction.deleteMany({
          where: {
            referenceType: { in: ['sale_return', 'sale_return_refund'] },
            referenceId: id,
          },
        });

        // 5. Delete the sale return record
        await tx.saleReturn.delete({ where: { id } });

        this.logger.log(`Retur penjualan ${saleReturn.returnNumber} dihapus`);
      },
      { timeout: 15000 },
    );
  }

  // ====================================================================
  // deletePurchaseReturn — reverse the purchase return effects
  // ====================================================================

  async deletePurchaseReturn(id: string) {
    const purchaseReturn = await this.prisma.purchaseReturn.findUnique({
      where: { id },
      include: {
        purchaseHeader: {
          select: { id: true, supplierId: true, purchaseType: true },
        },
      },
    });

    if (!purchaseReturn) {
      throw new NotFoundException(`Retur pembelian dengan ID ${id} tidak ditemukan`);
    }

    return this.prisma.$transaction(
      async (tx) => {
        const returnQty = new Decimal(purchaseReturn.quantity);
        const returnValue = new Decimal(purchaseReturn.returnValue);

        // 1. Restore FIFO batches: re-add remaining to purchase details
        if (purchaseReturn.purchaseHeaderId) {
          // Find the purchase details for this product and restore remaining
          const details = await tx.purchaseDetail.findMany({
            where: {
              purchaseHeaderId: purchaseReturn.purchaseHeaderId,
              productId: purchaseReturn.productId,
            },
            orderBy: { createdAt: 'asc' },
          });

          let remainingToRestore = new Decimal(returnQty);
          for (const detail of details) {
            if (remainingToRestore.lte(0)) break;
            const toRestore = Decimal.min(remainingToRestore, new Decimal(detail.returnQuantity));
            if (toRestore.gt(0)) {
              await tx.purchaseDetail.update({
                where: { id: detail.id },
                data: {
                  remaining: { increment: toRestore.toNumber() },
                  returnQuantity: { decrement: toRestore.toNumber() },
                },
              });
            }
            remainingToRestore = remainingToRestore.minus(toRestore);
          }
        } else {
          // Non-invoice return: restore FIFO batches oldest-first
          const batches = await tx.$queryRaw`
            SELECT id, remaining
            FROM purchase_details
            WHERE product_id = ${purchaseReturn.productId}::uuid
            ORDER BY purchase_date ASC, purchase_time ASC
            FOR UPDATE
          `;

          let remainingToRestore = new Decimal(returnQty);
          for (const batch of batches as any[]) {
            if (remainingToRestore.lte(0)) break;
            const toRestore = remainingToRestore;
            await tx.$executeRaw`
              UPDATE purchase_details SET remaining = remaining + ${toRestore.toNumber()}
              WHERE id = ${batch.id}::uuid
            `;
            remainingToRestore = remainingToRestore.minus(toRestore);
            break; // For non-invoice, restore to first batch
          }
        }

        // 2. Reconcile stock from FIFO sums
        const stockSum = await tx.$queryRaw`
          SELECT COALESCE(SUM(remaining), 0) as total
          FROM purchase_details
          WHERE product_id = ${purchaseReturn.productId}::uuid AND remaining > 0 AND is_validated = false
        `;
        await tx.product.update({
          where: { id: purchaseReturn.productId },
          data: { stockActual: Number((stockSum as any[])[0]?.total ?? 0) },
        });

        // 3. Restore purchase header total
        if (purchaseReturn.purchaseHeaderId) {
          await tx.purchaseHeader.update({
            where: { id: purchaseReturn.purchaseHeaderId },
            data: { total: { increment: returnValue.toNumber() } },
          });
        }

        // 4. Recalculate AP if kredit
        if (purchaseReturn.purchaseHeader?.purchaseType === 'kredit') {
          await recalculateSupplierAp(tx, purchaseReturn.supplierId);
        }

        // 5. Restore supplier.totalPurchases
        await tx.supplier.update({
          where: { id: purchaseReturn.supplierId },
          data: { totalPurchases: { increment: returnValue.toNumber() } },
        });

        // 6. Delete the purchase return record
        await tx.purchaseReturn.delete({ where: { id } });

        this.logger.log(`Retur pembelian ${purchaseReturn.returnNumber} dihapus`);
      },
      { timeout: 15000 },
    );
  }

  // ====================================================================
  // generateReturnNumber — RJ-YYMMDDNNNN or RB-YYMMDDNNNN (VB6 format)
  // ====================================================================

  private async generateReturnNumber(
    tx: any,
    prefix: 'RJ' | 'RB',
    returnDate: Date,
  ): Promise<string> {
    const dateStr = returnDate
      .toISOString()
      .slice(2, 10)
      .replace(/-/g, '');
    const fullPrefix = `${prefix}-${dateStr}`;

    if (prefix === 'RJ') {
      const last = await tx.saleReturn.findFirst({
        where: { returnNumber: { startsWith: fullPrefix } },
        orderBy: { returnNumber: 'desc' },
        select: { returnNumber: true },
      });

      let seq = 1;
      if (last) {
        const lastSeq = parseInt(last.returnNumber.slice(-4) || '0', 10);
        seq = lastSeq + 1;
      }
      return `${fullPrefix}${seq.toString().padStart(4, '0')}`;
    } else {
      const last = await tx.purchaseReturn.findFirst({
        where: { returnNumber: { startsWith: fullPrefix } },
        orderBy: { returnNumber: 'desc' },
        select: { returnNumber: true },
      });

      let seq = 1;
      if (last) {
        const lastSeq = parseInt(last.returnNumber.slice(-4) || '0', 10);
        seq = lastSeq + 1;
      }
      return `${fullPrefix}${seq.toString().padStart(4, '0')}`;
    }
  }
}
