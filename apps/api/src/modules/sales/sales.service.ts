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
import { CreateSaleDto } from './dto/create-sale.dto';
import { QuerySaleDto } from './dto/query-sale.dto';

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

    // Validate salesman if provided
    if (dto.salesmanId) {
      const salesman = await this.prisma.salesman.findUnique({
        where: { id: dto.salesmanId },
      });
      if (!salesman) {
        throw new NotFoundException(
          `Salesman dengan ID ${dto.salesmanId} tidak ditemukan`,
        );
      }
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
      if (customer && Number(customer.creditLimit) > 0) {
        let estimatedTotal = new Decimal(0);
        for (const item of dto.items) {
          let lineTotal = new Decimal(item.sellPrice).mul(
            new Decimal(item.quantity),
          );
          if (item.discountPct && item.discountPct > 0) {
            lineTotal = lineTotal.mul(
              new Decimal(1).minus(new Decimal(item.discountPct).div(100)),
            );
          }
          estimatedTotal = estimatedTotal.plus(lineTotal);
        }
        const currentAr = new Decimal(customer.outstandingAr);
        const dp = new Decimal(dto.downPayment ?? 0);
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
    const headerDiscount = new Decimal(dto.discount ?? 0);
    const headerTaxRate = new Decimal(dto.taxRate ?? 0);
    const downPayment = new Decimal(dto.downPayment ?? 0);

    return this.prisma.$transaction(
      async (tx) => {
        // Generate invoice number
        const invoiceNumber = await this.generateInvoiceNumber(tx, saleDate);

        // Process each item through FIFO
        let subtotal = new Decimal(0);
        let totalCommission = new Decimal(0);
        const allSaleDetails: any[] = [];

        for (const item of dto.items) {
          const qty = new Decimal(item.quantity);
          const sellPrice = new Decimal(item.sellPrice);
          const discountPct = new Decimal(item.discountPct ?? 0);
          const taxPct = new Decimal(item.taxPct ?? 0);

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

          // Calculate commission from product
          const product = productMap.get(item.productId);
          const itemCommission = product
            ? new Decimal(product.commission || 0).mul(qty)
            : new Decimal(0);
          totalCommission = totalCommission.plus(itemCommission);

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
              isPromo: item.isPromo ?? false,
            });
          }

          // Update product stock
          await tx.product.update({
            where: { id: item.productId },
            data: {
              stockActual: { decrement: qty.toNumber() },
            },
          });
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

        const settlement =
          dto.paymentType === 'kredit' ? 'belum_lunas' : 'lunas';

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
            commission: totalCommission.toDecimalPlaces(2).toNumber(),
            cardNumber: dto.cardNumber ?? null,
            totalPaid: dto.totalPaid ?? total.toDecimalPlaces(2).toNumber(),
            notes: dto.notes ?? null,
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
          const updateData: any = {
            totalPurchases: {
              increment: total.toDecimalPlaces(2).toNumber(),
            },
          };
          if (dto.paymentType === 'kredit') {
            const arIncrease = total
              .minus(downPayment)
              .toDecimalPlaces(2)
              .toNumber();
            if (arIncrease > 0) {
              updateData.outstandingAr = { increment: arIncrease };
            }
          }
          await tx.customer.update({
            where: { id: dto.customerId },
            data: updateData,
          });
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
    if (sale.receivablePayments.length > 0) {
      throw new BadRequestException(
        'Faktur sudah memiliki pembayaran piutang, tidak bisa dibatalkan',
      );
    }

    return this.prisma.$transaction(
      async (tx) => {
        // Reverse FIFO for each detail
        for (const detail of sale.details) {
          if (detail.purchaseDetailId) {
            await this.fifoService.reverseFifo(
              tx,
              detail.purchaseDetailId,
              new Decimal(detail.quantity),
            );
          }

          // Restore product stock
          await tx.product.update({
            where: { id: detail.productId },
            data: {
              stockActual: { increment: Number(detail.quantity) },
            },
          });
        }

        // If was kredit, reduce customer AR
        if (sale.customerId && sale.paymentType === 'kredit') {
          const arReduction = new Decimal(sale.total)
            .minus(new Decimal(sale.downPayment))
            .toDecimalPlaces(2)
            .toNumber();
          if (arReduction > 0) {
            await tx.customer.update({
              where: { id: sale.customerId },
              data: {
                outstandingAr: { decrement: arReduction },
              },
            });
          }
        }

        // Reduce customer totalPurchases
        if (sale.customerId) {
          await tx.customer.update({
            where: { id: sale.customerId },
            data: {
              totalPurchases: { decrement: Number(sale.total) },
            },
          });
        }

        // Create cancellation record (keeps sale header for audit trail)
        const cancellationNo = `BTL-${sale.invoiceNumber}`;
        await tx.invoiceCancellation.create({
          data: {
            cancellationNo,
            saleHeaderId: sale.id,
            reason,
            operator,
          },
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
  // generateInvoiceNumber — FJ-YYYYMMDD-NNNN
  // ====================================================================

  private async generateInvoiceNumber(
    tx: any,
    saleDate: Date,
  ): Promise<string> {
    const dateStr = saleDate.toISOString().slice(0, 10).replace(/-/g, '');
    const prefix = `FJ-${dateStr}`;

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
        lastSale.invoiceNumber.split('-').pop() || '0',
        10,
      );
      seq = lastSeq + 1;
    }

    return `${prefix}-${seq.toString().padStart(4, '0')}`;
  }
}
