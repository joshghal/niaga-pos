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
import { CreateSaleReturnDto } from './dto/create-sale-return.dto';
import { CreatePurchaseReturnDto } from './dto/create-purchase-return.dto';
import { QueryReturnDto } from './dto/query-return.dto';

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
  ) {}

  // ====================================================================
  // createSaleReturn — return items from a sale, reverse FIFO
  // ====================================================================

  async createSaleReturn(dto: CreateSaleReturnDto, operator: string) {
    // Validate sale exists and is not cancelled
    const sale = await this.prisma.saleHeader.findUnique({
      where: { id: dto.saleHeaderId },
      include: {
        details: {
          where: { productId: dto.productId },
          orderBy: { createdAt: 'desc' }, // LIFO for reversal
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
        let returnValue = sellPrice.mul(returnQty);
        if (discountPct.gt(0)) {
          returnValue = returnValue.mul(
            new Decimal(1).minus(discountPct.div(100)),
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
            saleHeaderId: dto.saleHeaderId,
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
          },
          include: {
            product: {
              select: { id: true, code: true, name: true, unit: true },
            },
          },
        });

        // Restore product stock
        await tx.product.update({
          where: { id: dto.productId },
          data: {
            stockActual: { increment: returnQty.toNumber() },
          },
        });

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
          // If sale was kredit, reduce AR
          if (sale.paymentType === 'kredit') {
            await tx.customer.update({
              where: { id: sale.customerId },
              data: {
                outstandingAr: {
                  decrement: returnValue.toDecimalPlaces(2).toNumber(),
                },
              },
            });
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
  // createPurchaseReturn — return items to supplier
  // ====================================================================

  async createPurchaseReturn(
    dto: CreatePurchaseReturnDto,
    operator: string,
  ) {
    // Validate purchase exists
    const purchase = await this.prisma.purchaseHeader.findUnique({
      where: { id: dto.purchaseHeaderId },
      include: {
        details: {
          where: { productId: dto.productId },
          orderBy: { createdAt: 'asc' },
        },
        supplier: { select: { id: true, code: true, name: true } },
      },
    });

    if (!purchase) {
      throw new NotFoundException(
        `Pembelian dengan ID ${dto.purchaseHeaderId} tidak ditemukan`,
      );
    }

    if (purchase.details.length === 0) {
      throw new BadRequestException(
        `Produk dengan ID ${dto.productId} tidak ada dalam faktur pembelian ini`,
      );
    }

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

        // Calculate return value
        const returnValue = purchasePrice
          .mul(returnQty)
          .toDecimalPlaces(2);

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
            purchaseHeaderId: dto.purchaseHeaderId,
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

        // Decrement product stock
        await tx.product.update({
          where: { id: dto.productId },
          data: {
            stockActual: { decrement: returnQty.toNumber() },
          },
        });

        // If purchase was kredit, reduce supplier AP
        if (purchase.purchaseType === 'kredit') {
          await tx.supplier.update({
            where: { id: purchase.supplierId },
            data: {
              outstandingAp: {
                decrement: returnValue.toNumber(),
              },
            },
          });
        }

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
  // generateReturnNumber — RJ-YYYYMMDD-NNNN or RB-YYYYMMDD-NNNN
  // ====================================================================

  private async generateReturnNumber(
    tx: any,
    prefix: 'RJ' | 'RB',
    returnDate: Date,
  ): Promise<string> {
    const dateStr = returnDate
      .toISOString()
      .slice(0, 10)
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
        const lastSeq = parseInt(
          last.returnNumber.split('-').pop() || '0',
          10,
        );
        seq = lastSeq + 1;
      }
      return `${fullPrefix}-${seq.toString().padStart(4, '0')}`;
    } else {
      const last = await tx.purchaseReturn.findFirst({
        where: { returnNumber: { startsWith: fullPrefix } },
        orderBy: { returnNumber: 'desc' },
        select: { returnNumber: true },
      });

      let seq = 1;
      if (last) {
        const lastSeq = parseInt(
          last.returnNumber.split('-').pop() || '0',
          10,
        );
        seq = lastSeq + 1;
      }
      return `${fullPrefix}-${seq.toString().padStart(4, '0')}`;
    }
  }
}
