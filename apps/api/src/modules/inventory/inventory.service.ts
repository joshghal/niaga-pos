import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import Decimal from 'decimal.js';
import { PrismaService } from '../../prisma/prisma.service';
import { PackagingService } from '../products/packaging.service';
import { CreateStockAdjustmentDto } from './dto/create-stock-adjustment.dto';
import { CreateTransferDto } from './dto/create-transfer.dto';
import { CreateStockOpnameDto } from './dto/create-stock-opname.dto';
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

  constructor(
    private readonly prisma: PrismaService,
    private readonly packagingService: PackagingService,
  ) {}

  // ====================================================================
  // createStockAdjustment — correct stock discrepancy
  // ====================================================================

  /**
   * VB6 ref: FrmPenyesuaianStok.frm lines 1113-1148
   * Stock decrease consumes FIFO batches oldest-first, then reconciles stock from SUM(remaining).
   * Stock increase just sets stockActual to the new value.
   */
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
    const stockAfterRequested = new Decimal(dto.actualStock);
    const difference = stockAfterRequested.minus(stockBefore);

    // qtyOut: positive if stock decreased (stock went out)
    const qtyOut = difference.lt(0) ? difference.abs() : new Decimal(0);

    return this.prisma.$transaction(async (tx) => {
      // Generate reference number
      const referenceNo = await this.generateAdjustmentNumber(
        tx,
        new Date(dto.adjustmentDate),
      );

      let stockAfter: Decimal;
      let totalCostConsumed = new Decimal(0);

      if (difference.lt(0)) {
        // VB6: Stock decrease — consume FIFO batches oldest-first
        const deficit = difference.abs();
        // DEV-INV-05: Include cost data (discounts + tax) for FIFO consumption
        // VB6 ref: FrmPenyesuaianStok.frm:1118
        const batches = await tx.$queryRaw`
          SELECT id, remaining, purchase_price,
                 discount_1, discount_2, discount_3, discount_4, tax_pct
          FROM purchase_details
          WHERE product_id = ${dto.productId}::uuid AND remaining > 0 AND is_validated = false
          ORDER BY purchase_date ASC, purchase_time ASC
          FOR UPDATE
        `;

        let remainingToDeduct = deficit;

        for (const batch of batches as any[]) {
          if (remainingToDeduct.lte(0)) break;
          const batchRemaining = new Decimal(batch.remaining);
          const toDeduct = Decimal.min(batchRemaining, remainingToDeduct);

          // DEV-INV-05: Calculate cost with 4-tier discounts + tax (VB6 pattern)
          let batchCost = new Decimal(batch.purchase_price);
          const discounts = [
            batch.discount_1,
            batch.discount_2,
            batch.discount_3,
            batch.discount_4,
          ];
          for (const d of discounts) {
            if (Number(d) > 0) {
              batchCost = batchCost.mul(
                new Decimal(1).minus(new Decimal(Number(d)).div(100)),
              );
            }
          }
          if (Number(batch.tax_pct) > 0) {
            batchCost = batchCost.mul(
              new Decimal(1).plus(new Decimal(Number(batch.tax_pct)).div(100)),
            );
          }
          totalCostConsumed = totalCostConsumed.plus(batchCost.mul(toDeduct));

          await tx.$executeRaw`
            UPDATE purchase_details
            SET remaining = remaining - ${toDeduct.toNumber()}
            WHERE id = ${batch.id}::uuid
          `;
          remainingToDeduct = remainingToDeduct.minus(toDeduct);
        }

        // VB6: Reconcile stock from FIFO sums
        const stockSum = await tx.$queryRaw`
          SELECT COALESCE(SUM(remaining), 0) as total
          FROM purchase_details
          WHERE product_id = ${dto.productId}::uuid AND remaining > 0 AND is_validated = false
        `;
        stockAfter = new Decimal(
          Number((stockSum as any[])[0]?.total ?? 0),
        );
      } else if (difference.gt(0)) {
        // A4: VB6 alignment — stock increase adjustments are not supported
        // VB6 ref: FrmPenyesuaianStok.frm only handles stock decrease
        // To add stock, use the purchase module instead.
        throw new BadRequestException(
          'Penyesuaian stok naik tidak didukung. Gunakan pembelian untuk menambah stok.',
        );
      } else {
        // No change
        stockAfter = stockAfterRequested;
      }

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

      // B10: Expense for stock loss — optional gate (VB6: FrmPenyesuaianStok.frm)
      if (difference.lt(0) && totalCostConsumed.gt(0) && dto.createExpense !== false) {
        await tx.operationalExpense.create({
          data: {
            expenseDate: new Date(dto.adjustmentDate),
            description: `Selisih stok (rugi): ${product.code} - ${product.name}, qty: ${difference.abs()}, ref: ${referenceNo}`,
            amount: totalCostConsumed.toDecimalPlaces(2).toNumber(),
            category: 'stock_loss',
            operator,
          },
        });
        this.logger.log(
          `DEV-INV-02: Biaya rugi stok Rp ${totalCostConsumed.toDecimalPlaces(2)} untuk ${referenceNo}`,
        );
      }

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
    userRole?: string,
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

    // DEV-INV-04: Strip cost-related fields for non-admin users
    const isAdmin = userRole === 'admin' || userRole === 'super_admin';
    const strippedData = isAdmin
      ? data
      : data.map((adj) => {
          const { qtyOut, ...rest } = adj as any;
          return rest;
        });

    return {
      data: strippedData,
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

    // DEV-P1-05: Transfer destination must be branch customer
    let destinationCustomerName: string | null = null;
    if (dto.destinationCustomerId) {
      const customer = await this.prisma.customer.findUnique({
        where: { id: dto.destinationCustomerId },
        select: { id: true, name: true, isBranch: true },
      });
      if (!customer) {
        throw new NotFoundException(
          `Pelanggan dengan ID ${dto.destinationCustomerId} tidak ditemukan`,
        );
      }
      if (!customer.isBranch) {
        throw new BadRequestException(
          `Pelanggan "${customer.name}" bukan cabang. Hanya pelanggan cabang yang bisa menerima transfer.`,
        );
      }
      destinationCustomerName = customer.name;
    }

    // Validate all products exist
    const productIds = [...new Set(dto.items.map((i) => i.productId))];
    const products = await this.prisma.product.findMany({
      where: { id: { in: productIds } },
      select: {
        id: true,
        code: true,
        name: true,
        stockActual: true,
        prices: {
          where: { priceLevel: 1 },
          select: { sellPrice: true },
        },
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

      // DEV-INV-09: Validate sell price exists before transfer
      const sellPrice1 = product.prices?.[0]?.sellPrice;
      if (!sellPrice1 || Number(sellPrice1) <= 0) {
        throw new BadRequestException(
          `Barang "${product.code}" belum memiliki harga jual (sellPrice level 1). Atur harga jual terlebih dahulu.`,
        );
      }
    }

    return this.prisma.$transaction(async (tx) => {
      // DEV-INV-11: Check stock sufficiency with packaging conversion fallback
      // VB6 ref: FrmTransfer.frm:1070-1078 calls StokBesar()/KonversiLagi()
      for (const item of dto.items) {
        const product = productMap.get(item.productId)!;
        const available = new Decimal(product.stockActual);
        const qty = new Decimal(item.quantity);

        if (available.lt(qty)) {
          // Try packaging conversion before rejecting
          const convCheck = await this.packagingService.checkConvertibleStock(
            tx,
            item.productId,
            qty,
          );
          if (convCheck.canConvert) {
            await this.packagingService.convertPackaging(
              tx,
              item.productId,
              qty,
            );
            this.logger.log(
              `DEV-INV-11: Konversi kemasan untuk ${product.code} dalam transfer`,
            );
            // Refresh product stock after conversion
            const refreshed = await tx.product.findUnique({
              where: { id: item.productId },
              select: { stockActual: true },
            });
            product.stockActual = refreshed!.stockActual;
          } else {
            throw new BadRequestException(
              `Stok ${product.code} tidak cukup. Tersedia: ${available}, diminta: ${item.quantity}`,
            );
          }
        }
      }

      const transferDate = new Date(dto.transferDate);
      const transferNumber = await this.generateTransferNumber(
        tx,
        transferDate,
      );

      let totalValue = new Decimal(0);

      // Create header
      // B12: Use customer name as destination when destinationCustomerId provided
      const header = await tx.transferHeader.create({
        data: {
          transferNumber,
          transferDate,
          destination: destinationCustomerName ?? (dto.destination ?? null),
          operator,
        },
      });

      // Create details and consume FIFO for each item
      // VB6 ref: Stock transfers consume FIFO when reducing stock
      for (const item of dto.items) {
        const qty = new Decimal(item.quantity);
        const product = productMap.get(item.productId)!;

        // DEV-INV-08: Get sell price from product price level 1
        const itemSellPrice = Number(product.prices?.[0]?.sellPrice ?? 0);

        // Consume FIFO batches oldest-first (same pattern as stock adjustment decrease)
        // DEV-INV-08: Also fetch purchase_header_id to resolve invoice number
        const batches = await tx.$queryRaw`
          SELECT pd.id, pd.purchase_price, pd.remaining, pd.purchase_header_id,
                 ph.invoice_number
          FROM purchase_details pd
          LEFT JOIN purchase_headers ph ON ph.id = pd.purchase_header_id
          WHERE pd.product_id = ${item.productId}::uuid AND pd.remaining > 0 AND pd.is_validated = false
          ORDER BY pd.purchase_date ASC, pd.purchase_time ASC
          FOR UPDATE OF pd
        `;

        let remainingToDeduct = qty;
        let weightedCost = new Decimal(0);
        let firstInvoice: string | null = null;

        for (const batch of batches as any[]) {
          if (remainingToDeduct.lte(0)) break;
          const batchRemaining = new Decimal(batch.remaining);
          const toDeduct = Decimal.min(batchRemaining, remainingToDeduct);
          const batchPrice = new Decimal(batch.purchase_price);

          weightedCost = weightedCost.plus(batchPrice.mul(toDeduct));

          // DEV-INV-08: Capture first consumed batch's purchase invoice
          if (!firstInvoice && batch.invoice_number) {
            firstInvoice = batch.invoice_number;
          }

          await tx.$executeRaw`
            UPDATE purchase_details
            SET remaining = remaining - ${toDeduct.toNumber()}
            WHERE id = ${batch.id}::uuid
          `;
          remainingToDeduct = remainingToDeduct.minus(toDeduct);
        }

        // Use weighted average purchase price for this transfer item
        const purchasePrice = qty.gt(0)
          ? weightedCost.div(qty).toDecimalPlaces(2)
          : new Decimal(0);

        // DEV-P1-06: Validate sell price >= purchase price
        if (new Decimal(itemSellPrice).lt(purchasePrice) && purchasePrice.gt(0)) {
          throw new BadRequestException(
            `Harga jual ${product.code} (${itemSellPrice}) lebih rendah dari harga beli (${purchasePrice}). Transfer tidak diizinkan.`,
          );
        }

        // DEV-INV-08: Store sellPrice + sourcePurchaseInvoice on transfer detail
        await tx.transferDetail.create({
          data: {
            transferHeaderId: header.id,
            productId: item.productId,
            quantity: qty.toNumber(),
            purchasePrice: purchasePrice.toNumber(),
            sellPrice: itemSellPrice,
            sourcePurchaseInvoice: firstInvoice,
          },
        });

        totalValue = totalValue.plus(weightedCost);

        // Reconcile stock from FIFO sums
        const stockSum = await tx.$queryRaw`
          SELECT COALESCE(SUM(remaining), 0) as total
          FROM purchase_details
          WHERE product_id = ${item.productId}::uuid AND remaining > 0 AND is_validated = false
        `;
        const fifoStock = new Decimal(
          Number((stockSum as any[])[0]?.total ?? 0),
        );
        await tx.product.update({
          where: { id: item.productId },
          data: { stockActual: fifoStock.toNumber() },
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
        // Purchases IN (exclude stock adjustment batches which have no purchaseHeader)
        this.prisma.$queryRaw<
          { id: string; quantity: string; purchase_price: string; created_at: Date; invoice_number: string; purchase_date: Date }[]
        >`
          SELECT pd.id, pd.quantity, pd.purchase_price, pd.created_at,
                 ph.invoice_number, ph.purchase_date
          FROM purchase_details pd
          JOIN purchase_headers ph ON ph.id = pd.purchase_header_id
          WHERE pd.product_id = ${query.productId}::uuid
            AND pd.purchase_header_id IS NOT NULL
            ${hasDateFilter && query.dateFrom ? Prisma.sql`AND pd.created_at >= ${new Date(query.dateFrom)}::timestamptz` : Prisma.empty}
            ${hasDateFilter && query.dateTo ? Prisma.sql`AND pd.created_at <= ${new Date(query.dateTo)}::timestamptz` : Prisma.empty}
          ORDER BY pd.created_at ASC
        `,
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
        date: p.created_at,
        type: 'purchase',
        reference: p.invoice_number,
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
  // Transfer Types — simple lookup CRUD
  // ====================================================================

  async findTransferTypes() {
    return this.prisma.transferType.findMany({
      orderBy: { code: 'asc' },
    });
  }

  async createTransferType(dto: { code: string; description: string }) {
    return this.prisma.transferType.create({
      data: { code: dto.code, description: dto.description },
    });
  }

  // ====================================================================
  // stockOpname — batch stock count with variance calculation
  // ====================================================================

  async stockOpname(dto: CreateStockOpnameDto, operator: string) {
    const opnameDate = dto.opnameDate
      ? new Date(dto.opnameDate)
      : new Date();

    if (!dto.items || dto.items.length === 0) {
      throw new BadRequestException('Item stock opname tidak boleh kosong');
    }

    // Validate all products exist
    const productIds = [...new Set(dto.items.map((i) => i.productId))];
    const products = await this.prisma.product.findMany({
      where: { id: { in: productIds } },
      select: { id: true, code: true, name: true, stockActual: true },
    });
    const productMap = new Map(products.map((p) => [p.id, p]));

    for (const item of dto.items) {
      if (!productMap.has(item.productId)) {
        throw new NotFoundException(
          `Produk dengan ID ${item.productId} tidak ditemukan`,
        );
      }
    }

    const adjustments: any[] = [];

    for (const item of dto.items) {
      const product = productMap.get(item.productId)!;
      const systemStock = new Decimal(product.stockActual);
      const physicalCount = new Decimal(item.physicalCount);
      const variance = physicalCount.minus(systemStock);

      if (variance.eq(0)) {
        continue; // No adjustment needed
      }

      // Only handle stock decrease (variance < 0) via FIFO consumption
      // Stock increase is not supported per VB6 alignment (A4)
      if (variance.gt(0)) {
        // Skip increase items — log but don't adjust
        this.logger.warn(
          `Stock opname: ${product.code} has positive variance ${variance} — skipped (use purchase to add stock)`,
        );
        adjustments.push({
          productId: item.productId,
          productCode: product.code,
          systemStock: systemStock.toNumber(),
          physicalCount: item.physicalCount,
          variance: variance.toNumber(),
          adjusted: false,
          reason: 'Positive variance — use purchase to add stock',
        });
        continue;
      }

      // Create stock adjustment for decrease
      const adjustment = await this.createStockAdjustment(
        {
          adjustmentDate: opnameDate.toISOString().slice(0, 10),
          productId: item.productId,
          actualStock: item.physicalCount,
          reason: `Stock opname — selisih: ${variance}`,
        },
        operator,
      );

      adjustments.push({
        productId: item.productId,
        productCode: product.code,
        systemStock: systemStock.toNumber(),
        physicalCount: item.physicalCount,
        variance: variance.toNumber(),
        adjusted: true,
        adjustmentId: adjustment.id,
      });
    }

    return {
      opnameDate: opnameDate.toISOString().slice(0, 10),
      totalItems: dto.items.length,
      adjustedCount: adjustments.filter((a) => a.adjusted).length,
      adjustments,
    };
  }

  // ====================================================================
  // confirmTransfer — mark a pending transfer as confirmed
  // ====================================================================

  async confirmTransfer(id: string) {
    const transfer = await this.prisma.transferHeader.findUnique({
      where: { id },
      select: { id: true, transferNumber: true, status: true },
    });

    if (!transfer) {
      throw new NotFoundException(
        `Transfer dengan ID ${id} tidak ditemukan`,
      );
    }

    if (transfer.status === 'confirmed') {
      throw new BadRequestException(
        `Transfer ${transfer.transferNumber} sudah dikonfirmasi`,
      );
    }

    const updated = await this.prisma.transferHeader.update({
      where: { id },
      data: { status: 'confirmed' },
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

    this.logger.log(`Transfer ${transfer.transferNumber} dikonfirmasi`);

    return updated;
  }

  // ====================================================================
  // generateAdjustmentNumber — SA-YYMMDDNNNN (VB6 format)
  // ====================================================================

  private async generateAdjustmentNumber(
    tx: any,
    adjustmentDate: Date,
  ): Promise<string> {
    const dateStr = adjustmentDate
      .toISOString()
      .slice(2, 10)
      .replace(/-/g, '');
    const prefix = `SA-${dateStr}`;

    const last = await tx.stockAdjustment.findFirst({
      where: { referenceNo: { startsWith: prefix } },
      orderBy: { referenceNo: 'desc' },
      select: { referenceNo: true },
    });

    let seq = 1;
    if (last) {
      const lastSeq = parseInt(last.referenceNo.slice(-4) || '0', 10);
      seq = lastSeq + 1;
    }
    return `${prefix}${seq.toString().padStart(4, '0')}`;
  }

  // ====================================================================
  // generateTransferNumber — TF-YYMMDDNNNN (VB6 format)
  // ====================================================================

  private async generateTransferNumber(
    tx: any,
    transferDate: Date,
  ): Promise<string> {
    const dateStr = transferDate
      .toISOString()
      .slice(2, 10)
      .replace(/-/g, '');
    const prefix = `TF-${dateStr}`;

    const last = await tx.transferHeader.findFirst({
      where: { transferNumber: { startsWith: prefix } },
      orderBy: { transferNumber: 'desc' },
      select: { transferNumber: true },
    });

    let seq = 1;
    if (last) {
      const lastSeq = parseInt(last.transferNumber.slice(-4) || '0', 10);
      seq = lastSeq + 1;
    }
    return `${prefix}${seq.toString().padStart(4, '0')}`;
  }
}
