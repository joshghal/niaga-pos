import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import Decimal from 'decimal.js';
import { PrismaService } from '../../prisma/prisma.service';
import { CreatePurchaseDto } from './dto/create-purchase.dto';
import { QueryPurchaseDto } from './dto/query-purchase.dto';

/** Shape returned by paginated queries (mirrors @kompres/shared PaginatedResult). */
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
export class PurchasesService {
  private readonly logger = new Logger(PurchasesService.name);

  constructor(private readonly prisma: PrismaService) {}

  // ====================================================================
  // create — create purchase header + details in a transaction
  // ====================================================================

  async create(dto: CreatePurchaseDto, operator: string) {
    // Check for duplicate invoice number
    const existing = await this.prisma.purchaseHeader.findUnique({
      where: { invoiceNumber: dto.invoiceNumber },
    });

    if (existing) {
      throw new ConflictException(
        `Nomor faktur "${dto.invoiceNumber}" sudah digunakan`,
      );
    }

    // Validate supplier exists
    const supplier = await this.prisma.supplier.findUnique({
      where: { id: dto.supplierId },
    });

    if (!supplier) {
      throw new NotFoundException(
        `Supplier dengan ID ${dto.supplierId} tidak ditemukan`,
      );
    }

    if (!supplier.isActive) {
      throw new BadRequestException(
        `Supplier "${supplier.name}" sudah tidak aktif`,
      );
    }

    // Validate all product IDs exist
    const productIds = dto.details.map((d) => d.productId);
    const uniqueProductIds = [...new Set(productIds)];

    const products = await this.prisma.product.findMany({
      where: { id: { in: uniqueProductIds } },
      select: { id: true, code: true, name: true, isActive: true },
    });

    const productMap = new Map(products.map((p) => [p.id, p]));

    for (const detail of dto.details) {
      const product = productMap.get(detail.productId);
      if (!product) {
        throw new NotFoundException(
          `Barang dengan ID ${detail.productId} tidak ditemukan`,
        );
      }
      if (!product.isActive) {
        throw new BadRequestException(
          `Barang "${product.code} - ${product.name}" sudah tidak aktif`,
        );
      }
    }

    // Validate detail array is not empty
    if (dto.details.length === 0) {
      throw new BadRequestException(
        'Detail pembelian tidak boleh kosong',
      );
    }

    const purchaseDate = new Date(dto.purchaseDate);
    const purchaseTime = new Date();
    const headerDiscount = new Decimal(dto.discount ?? 0);
    const headerTaxRate = new Decimal(dto.taxRate ?? 0);
    const downPayment = new Decimal(dto.downPayment ?? 0);

    return this.prisma.$transaction(async (tx) => {
      // Calculate subtotal from detail lines
      let subtotal = new Decimal(0);

      for (const detail of dto.details) {
        const linePrice = new Decimal(detail.purchasePrice);
        const lineQty = new Decimal(detail.quantity);
        let lineTotal = linePrice.mul(lineQty);

        // Apply cascading discounts (discount1 through discount4)
        const discounts = [
          detail.discount1 ?? 0,
          detail.discount2 ?? 0,
          detail.discount3 ?? 0,
          detail.discount4 ?? 0,
        ];

        for (const disc of discounts) {
          if (disc > 0) {
            lineTotal = lineTotal.mul(new Decimal(1).minus(new Decimal(disc).div(100)));
          }
        }

        // Apply per-line tax
        if (detail.taxPct && detail.taxPct > 0) {
          lineTotal = lineTotal.mul(
            new Decimal(1).plus(new Decimal(detail.taxPct).div(100)),
          );
        }

        subtotal = subtotal.plus(lineTotal);
      }

      // Apply header-level discount
      let total = subtotal;
      if (headerDiscount.gt(0)) {
        total = total.mul(new Decimal(1).minus(headerDiscount.div(100)));
      }

      // Apply header-level tax
      if (headerTaxRate.gt(0)) {
        total = total.mul(new Decimal(1).plus(headerTaxRate.div(100)));
      }

      // Determine settlement status
      const settlement =
        dto.purchaseType === 'kredit' ? 'belum_lunas' : 'lunas';

      // Create purchase header
      const header = await tx.purchaseHeader.create({
        data: {
          invoiceNumber: dto.invoiceNumber,
          purchaseDate,
          supplierId: dto.supplierId,
          purchaseType: dto.purchaseType,
          subtotal: subtotal.toDecimalPlaces(2).toNumber(),
          total: total.toDecimalPlaces(2).toNumber(),
          downPayment: downPayment.toDecimalPlaces(2).toNumber(),
          taxRate: headerTaxRate.toDecimalPlaces(2).toNumber(),
          discount: headerDiscount.toDecimalPlaces(2).toNumber(),
          operator,
          settlement,
          dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
          taxInvoiceNo: dto.taxInvoiceNo ?? null,
        },
      });

      // Create purchase details (FIFO queue entries: remaining = quantity)
      for (const detail of dto.details) {
        await tx.purchaseDetail.create({
          data: {
            purchaseHeaderId: header.id,
            productId: detail.productId,
            purchasePrice: detail.purchasePrice,
            quantity: detail.quantity,
            remaining: detail.quantity,
            discount1: detail.discount1 ?? 0,
            discount2: detail.discount2 ?? 0,
            discount3: detail.discount3 ?? 0,
            discount4: detail.discount4 ?? 0,
            taxPct: detail.taxPct ?? 0,
            originTaxPct: detail.taxPct ?? 0,
            purchaseDate,
            purchaseTime,
          },
        });

        // Update product stock: stockActual += quantity
        await tx.product.update({
          where: { id: detail.productId },
          data: {
            stockActual: {
              increment: detail.quantity,
            },
            // Update purchasePrice to this latest purchase price
            purchasePrice: detail.purchasePrice,
          },
        });
      }

      // If kredit, update supplier outstandingAp
      if (dto.purchaseType === 'kredit') {
        const outstandingIncrease = total
          .minus(downPayment)
          .toDecimalPlaces(2)
          .toNumber();

        if (outstandingIncrease > 0) {
          await tx.supplier.update({
            where: { id: dto.supplierId },
            data: {
              outstandingAp: {
                increment: outstandingIncrease,
              },
            },
          });
        }
      }

      // Update supplier totalPurchases
      await tx.supplier.update({
        where: { id: dto.supplierId },
        data: {
          totalPurchases: {
            increment: total.toDecimalPlaces(2).toNumber(),
          },
        },
      });

      this.logger.log(
        `Pembelian ${dto.invoiceNumber} berhasil dibuat oleh ${operator} — total: ${total.toDecimalPlaces(2)}`,
      );

      // Return the created purchase with details
      return tx.purchaseHeader.findUnique({
        where: { id: header.id },
        include: {
          supplier: {
            select: { id: true, code: true, name: true },
          },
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
  // findAll — paginated list with search/filter
  // ====================================================================

  async findAll(query: QueryPurchaseDto): Promise<PaginatedResult<any>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    // Build where clause
    const where: Prisma.PurchaseHeaderWhereInput = {};

    // Search by invoiceNumber (case-insensitive)
    if (query.search) {
      where.invoiceNumber = { contains: query.search, mode: 'insensitive' };
    }

    // Filter by supplier
    if (query.supplierId) {
      where.supplierId = query.supplierId;
    }

    // Filter by purchase type
    if (query.purchaseType) {
      where.purchaseType = query.purchaseType;
    }

    // Filter by settlement status
    if (query.settlement) {
      where.settlement = query.settlement;
    }

    // Filter by date range
    if (query.dateFrom || query.dateTo) {
      where.purchaseDate = {};
      if (query.dateFrom) {
        where.purchaseDate.gte = new Date(query.dateFrom);
      }
      if (query.dateTo) {
        where.purchaseDate.lte = new Date(query.dateTo);
      }
    }

    // Build orderBy
    const sortBy = query.sortBy ?? 'purchaseDate';
    const sortOrder = query.sortOrder ?? 'desc';
    const orderBy: Prisma.PurchaseHeaderOrderByWithRelationInput = {
      [sortBy]: sortOrder,
    };

    const [data, total] = await Promise.all([
      this.prisma.purchaseHeader.findMany({
        where,
        orderBy,
        skip,
        take: limit,
        include: {
          supplier: {
            select: { id: true, code: true, name: true },
          },
          _count: {
            select: { details: true },
          },
        },
      }),
      this.prisma.purchaseHeader.count({ where }),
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
  // findOne — single purchase with all details
  // ====================================================================

  async findOne(id: string) {
    const purchase = await this.prisma.purchaseHeader.findUnique({
      where: { id },
      include: {
        supplier: {
          select: {
            id: true,
            code: true,
            name: true,
            address: true,
            phone: true,
            contactPerson: true,
          },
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
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!purchase) {
      throw new NotFoundException(
        `Pembelian dengan ID ${id} tidak ditemukan`,
      );
    }

    return purchase;
  }
}
