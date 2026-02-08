import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import Decimal from 'decimal.js';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateStockAdjustmentDto } from './dto/create-stock-adjustment.dto';
import { CreateTransferDto } from './dto/create-transfer.dto';
import {
  QueryStockAdjustmentDto,
  QueryTransferDto,
  QueryStockMutationDto,
} from './dto/query-inventory.dto';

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
export class InventoryService {
  private readonly logger = new Logger(InventoryService.name);

  constructor(private readonly prisma: PrismaService) {}

  // ====================================================================
  // createStockAdjustment — correct stock discrepancy
  // ====================================================================

  async createStockAdjustment(
    dto: CreateStockAdjustmentDto,
    operator: string,
  ) {
    const product = await this.prisma.product.findUnique({
      where: { id: dto.productId },
      select: { id: true, code: true, name: true, stockActual: true },
    });

    if (!product) {
      throw new NotFoundException(
        `Produk dengan ID ${dto.productId} tidak ditemukan`,
      );
    }

    const stockBefore = new Decimal(product.stockActual);
    const stockAfter = new Decimal(dto.actualStock);
    const difference = stockAfter.minus(stockBefore);

    // qtyOut: positive if stock decreased (stock went out)
    const qtyOut = difference.lt(0) ? difference.abs() : new Decimal(0);

    return this.prisma.$transaction(async (tx) => {
      // Generate reference number
      const referenceNo = await this.generateAdjustmentNumber(
        tx,
        new Date(dto.adjustmentDate),
      );

      // Create adjustment record
      const adjustment = await tx.stockAdjustment.create({
        data: {
          referenceNo,
          adjustmentDate: new Date(dto.adjustmentDate),
          productId: dto.productId,
          stockBefore: stockBefore.toNumber(),
          stockAfter: stockAfter.toNumber(),
          difference: difference.toNumber(),
          qtyOut: qtyOut.toNumber(),
          reason: dto.reason ?? null,
          operator,
        },
        include: {
          product: {
            select: { id: true, code: true, name: true, unit: true },
          },
        },
      });

      // Update actual product stock
      await tx.product.update({
        where: { id: dto.productId },
        data: { stockActual: stockAfter.toNumber() },
      });

      this.logger.log(
        `Penyesuaian stok ${referenceNo} oleh ${operator}: ${product.code} ${stockBefore} → ${stockAfter} (${difference.gt(0) ? '+' : ''}${difference})`,
      );

      return adjustment;
    });
  }

  // ====================================================================
  // findStockAdjustments — paginated list
  // ====================================================================

  async findStockAdjustments(
    query: QueryStockAdjustmentDto,
  ): Promise<PaginatedResult<any>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.StockAdjustmentWhereInput = {};

    if (query.search) {
      where.referenceNo = { contains: query.search, mode: 'insensitive' };
    }
    if (query.productId) {
      where.productId = query.productId;
    }
    if (query.dateFrom || query.dateTo) {
      where.adjustmentDate = {};
      if (query.dateFrom) {
        where.adjustmentDate.gte = new Date(query.dateFrom);
      }
      if (query.dateTo) {
        where.adjustmentDate.lte = new Date(query.dateTo);
      }
    }

    const sortBy = query.sortBy ?? 'createdAt';
    const sortOrder = query.sortOrder ?? 'desc';
    const orderBy: Prisma.StockAdjustmentOrderByWithRelationInput = {
      [sortBy]: sortOrder,
    };

    const [data, total] = await Promise.all([
      this.prisma.stockAdjustment.findMany({
        where,
        orderBy,
        skip,
        take: limit,
        include: {
          product: {
            select: { id: true, code: true, name: true, unit: true },
          },
        },
      }),
      this.prisma.stockAdjustment.count({ where }),
    ]);

    return {
      data,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  // ====================================================================
  // createTransfer — move stock out to another location
  // ====================================================================

  async createTransfer(dto: CreateTransferDto, operator: string) {
    if (dto.items.length === 0) {
      throw new BadRequestException('Detail transfer tidak boleh kosong');
    }

    // Validate all products exist
    const productIds = [...new Set(dto.items.map((i) => i.productId))];
    const products = await this.prisma.product.findMany({
      where: { id: { in: productIds } },
      select: { id: true, code: true, name: true, stockActual: true },
    });
    const productMap = new Map(products.map((p) => [p.id, p]));

    for (const item of dto.items) {
      const product = productMap.get(item.productId);
      if (!product) {
        throw new NotFoundException(
          `Barang dengan ID ${item.productId} tidak ditemukan`,
        );
      }
      // Check sufficient stock
      const available = new Decimal(product.stockActual);
      if (available.lt(new Decimal(item.quantity))) {
        throw new BadRequestException(
          `Stok ${product.code} tidak cukup. Tersedia: ${available}, diminta: ${item.quantity}`,
        );
      }
    }

    return this.prisma.$transaction(async (tx) => {
      const transferDate = new Date(dto.transferDate);
      const transferNumber = await this.generateTransferNumber(
        tx,
        transferDate,
      );

      let totalValue = new Decimal(0);

      // Create header
      const header = await tx.transferHeader.create({
        data: {
          transferNumber,
          transferDate,
          destination: dto.destination ?? null,
          operator,
        },
      });

      // Create details and update stock
      for (const item of dto.items) {
        const qty = new Decimal(item.quantity);

        // Get current cost price from latest purchase for valuation
        const latestBatch = await tx.purchaseDetail.findFirst({
          where: { productId: item.productId, remaining: { gt: 0 } },
          orderBy: { createdAt: 'asc' },
          select: { purchasePrice: true },
        });

        const purchasePrice = latestBatch
          ? new Decimal(latestBatch.purchasePrice)
          : new Decimal(0);

        await tx.transferDetail.create({
          data: {
            transferHeaderId: header.id,
            productId: item.productId,
            quantity: qty.toNumber(),
            purchasePrice: purchasePrice.toNumber(),
          },
        });

        totalValue = totalValue.plus(purchasePrice.mul(qty));

        // Decrement stock
        await tx.product.update({
          where: { id: item.productId },
          data: { stockActual: { decrement: qty.toNumber() } },
        });
      }

      // Update total value on header
      await tx.transferHeader.update({
        where: { id: header.id },
        data: { totalValue: totalValue.toDecimalPlaces(2).toNumber() },
      });

      this.logger.log(
        `Transfer ${transferNumber} dibuat oleh ${operator} — ${dto.items.length} item(s)`,
      );

      // Return with includes
      return tx.transferHeader.findUnique({
        where: { id: header.id },
        include: {
          details: {
            include: {
              product: {
                select: { id: true, code: true, name: true, unit: true },
              },
            },
          },
        },
      });
    });
  }

  // ====================================================================
  // findTransfers — paginated list
  // ====================================================================

  async findTransfers(
    query: QueryTransferDto,
  ): Promise<PaginatedResult<any>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.TransferHeaderWhereInput = {};

    if (query.search) {
      where.transferNumber = { contains: query.search, mode: 'insensitive' };
    }
    if (query.dateFrom || query.dateTo) {
      where.transferDate = {};
      if (query.dateFrom) {
        where.transferDate.gte = new Date(query.dateFrom);
      }
      if (query.dateTo) {
        where.transferDate.lte = new Date(query.dateTo);
      }
    }

    const sortBy = query.sortBy ?? 'createdAt';
    const sortOrder = query.sortOrder ?? 'desc';
    const orderBy: Prisma.TransferHeaderOrderByWithRelationInput = {
      [sortBy]: sortOrder,
    };

    const [data, total] = await Promise.all([
      this.prisma.transferHeader.findMany({
        where,
        orderBy,
        skip,
        take: limit,
        include: {
          _count: { select: { details: true } },
        },
      }),
      this.prisma.transferHeader.count({ where }),
    ]);

    return {
      data,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  // ====================================================================
  // getStockMutation — combined in/out log for a product
  // ====================================================================

  async getStockMutation(query: QueryStockMutationDto) {
    const product = await this.prisma.product.findUnique({
      where: { id: query.productId },
      select: { id: true, code: true, name: true, unit: true, stockActual: true },
    });

    if (!product) {
      throw new NotFoundException(
        `Produk dengan ID ${query.productId} tidak ditemukan`,
      );
    }

    const page = query.page ?? 1;
    const limit = query.limit ?? 50;

    const dateFilter: any = {};
    if (query.dateFrom) dateFilter.gte = new Date(query.dateFrom);
    if (query.dateTo) dateFilter.lte = new Date(query.dateTo);
    const hasDateFilter = query.dateFrom || query.dateTo;

    // Fetch all mutation sources in parallel
    const [purchases, sales, saleReturns, purchaseReturns, adjustments, transfers] =
      await Promise.all([
        // Purchases IN
        this.prisma.purchaseDetail.findMany({
          where: {
            productId: query.productId,
            ...(hasDateFilter ? { createdAt: dateFilter } : {}),
          },
          select: {
            id: true,
            quantity: true,
            purchasePrice: true,
            createdAt: true,
            purchaseHeader: {
              select: { invoiceNumber: true, purchaseDate: true },
            },
          },
          orderBy: { createdAt: 'asc' },
        }),
        // Sales OUT
        this.prisma.saleDetail.findMany({
          where: {
            productId: query.productId,
            ...(hasDateFilter ? { createdAt: dateFilter } : {}),
          },
          select: {
            id: true,
            quantity: true,
            sellPrice: true,
            costPrice: true,
            createdAt: true,
            saleHeader: {
              select: { invoiceNumber: true, saleDate: true },
            },
          },
          orderBy: { createdAt: 'asc' },
        }),
        // Sale Returns IN
        this.prisma.saleReturn.findMany({
          where: {
            productId: query.productId,
            ...(hasDateFilter ? { returnDate: dateFilter } : {}),
          },
          select: {
            id: true,
            quantity: true,
            returnNumber: true,
            returnDate: true,
            createdAt: true,
          },
          orderBy: { createdAt: 'asc' },
        }),
        // Purchase Returns OUT
        this.prisma.purchaseReturn.findMany({
          where: {
            productId: query.productId,
            ...(hasDateFilter ? { returnDate: dateFilter } : {}),
          },
          select: {
            id: true,
            quantity: true,
            returnNumber: true,
            returnDate: true,
            createdAt: true,
          },
          orderBy: { createdAt: 'asc' },
        }),
        // Adjustments +/-
        this.prisma.stockAdjustment.findMany({
          where: {
            productId: query.productId,
            ...(hasDateFilter ? { adjustmentDate: dateFilter } : {}),
          },
          select: {
            id: true,
            referenceNo: true,
            difference: true,
            adjustmentDate: true,
            createdAt: true,
          },
          orderBy: { createdAt: 'asc' },
        }),
        // Transfers OUT
        this.prisma.transferDetail.findMany({
          where: {
            productId: query.productId,
            ...(hasDateFilter ? { createdAt: dateFilter } : {}),
          },
          select: {
            id: true,
            quantity: true,
            createdAt: true,
            transferHeader: {
              select: { transferNumber: true, transferDate: true },
            },
          },
          orderBy: { createdAt: 'asc' },
        }),
      ]);

    // Combine into a unified mutation log
    type MutationEntry = {
      date: Date;
      type: string;
      reference: string;
      quantityIn: number;
      quantityOut: number;
    };

    const mutations: MutationEntry[] = [];

    for (const p of purchases) {
      mutations.push({
        date: p.createdAt,
        type: 'purchase',
        reference: p.purchaseHeader.invoiceNumber,
        quantityIn: Number(p.quantity),
        quantityOut: 0,
      });
    }

    for (const s of sales) {
      mutations.push({
        date: s.createdAt,
        type: 'sale',
        reference: s.saleHeader.invoiceNumber,
        quantityIn: 0,
        quantityOut: Number(s.quantity),
      });
    }

    for (const sr of saleReturns) {
      mutations.push({
        date: sr.createdAt,
        type: 'sale_return',
        reference: sr.returnNumber,
        quantityIn: Number(sr.quantity),
        quantityOut: 0,
      });
    }

    for (const pr of purchaseReturns) {
      mutations.push({
        date: pr.createdAt,
        type: 'purchase_return',
        reference: pr.returnNumber,
        quantityIn: 0,
        quantityOut: Number(pr.quantity),
      });
    }

    for (const a of adjustments) {
      const diff = Number(a.difference);
      mutations.push({
        date: a.createdAt,
        type: 'adjustment',
        reference: a.referenceNo,
        quantityIn: diff > 0 ? diff : 0,
        quantityOut: diff < 0 ? Math.abs(diff) : 0,
      });
    }

    for (const t of transfers) {
      mutations.push({
        date: t.createdAt,
        type: 'transfer',
        reference: t.transferHeader.transferNumber,
        quantityIn: 0,
        quantityOut: Number(t.quantity),
      });
    }

    // Sort by date
    mutations.sort((a, b) => a.date.getTime() - b.date.getTime());

    // Paginate
    const total = mutations.length;
    const skip = (page - 1) * limit;
    const paginated = mutations.slice(skip, skip + limit);

    return {
      product: {
        id: product.id,
        code: product.code,
        name: product.name,
        unit: product.unit,
        currentStock: Number(product.stockActual),
      },
      data: paginated,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  // ====================================================================
  // generateAdjustmentNumber — SA-YYYYMMDD-NNNN
  // ====================================================================

  private async generateAdjustmentNumber(
    tx: any,
    adjustmentDate: Date,
  ): Promise<string> {
    const dateStr = adjustmentDate
      .toISOString()
      .slice(0, 10)
      .replace(/-/g, '');
    const prefix = `SA-${dateStr}`;

    const last = await tx.stockAdjustment.findFirst({
      where: { referenceNo: { startsWith: prefix } },
      orderBy: { referenceNo: 'desc' },
      select: { referenceNo: true },
    });

    let seq = 1;
    if (last) {
      const lastSeq = parseInt(last.referenceNo.split('-').pop() || '0', 10);
      seq = lastSeq + 1;
    }
    return `${prefix}-${seq.toString().padStart(4, '0')}`;
  }

  // ====================================================================
  // generateTransferNumber — TF-YYYYMMDD-NNNN
  // ====================================================================

  private async generateTransferNumber(
    tx: any,
    transferDate: Date,
  ): Promise<string> {
    const dateStr = transferDate
      .toISOString()
      .slice(0, 10)
      .replace(/-/g, '');
    const prefix = `TF-${dateStr}`;

    const last = await tx.transferHeader.findFirst({
      where: { transferNumber: { startsWith: prefix } },
      orderBy: { transferNumber: 'desc' },
      select: { transferNumber: true },
    });

    let seq = 1;
    if (last) {
      const lastSeq = parseInt(last.transferNumber.split('-').pop() || '0', 10);
      seq = lastSeq + 1;
    }
    return `${prefix}-${seq.toString().padStart(4, '0')}`;
  }
}
