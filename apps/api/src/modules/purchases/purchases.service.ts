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
import { FinanceService } from '../finance/finance.service';
import { PackagingService } from '../products/packaging.service';
import { SettingsService } from '../settings/settings.service';
import { CreatePurchaseDto } from './dto/create-purchase.dto';
import { QueryPurchaseDto } from './dto/query-purchase.dto';
import { recalculateSupplierAp } from '../../common/helpers/balance-recalculation.helper';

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

  constructor(
    private readonly prisma: PrismaService,
    private readonly financeService: FinanceService,
    private readonly packagingService: PackagingService,
    private readonly settingsService: SettingsService,
  ) {}

  // ====================================================================
  // create — create purchase header + details in a transaction
  // ====================================================================

  async create(dto: CreatePurchaseDto, operator: string) {
    // DEV-PUR-15: "NV-" prefix reserved for validation purchases (VB6: FrmPembelian.frm:2928-2933)
    if (dto.invoiceNumber?.toUpperCase().startsWith('NV') && !dto.isValidation) {
      throw new BadRequestException(
        'Prefix "NV" hanya untuk faktur validasi',
      );
    }

    // DEV-PUR-10: Auto-generate invoice number if not provided
    if (dto.invoiceNumber) {
      // Check for duplicate invoice number
      const existing = await this.prisma.purchaseHeader.findUnique({
        where: { invoiceNumber: dto.invoiceNumber },
      });

      if (existing) {
        throw new ConflictException(
          `Nomor faktur "${dto.invoiceNumber}" sudah digunakan`,
        );
      }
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

    return this._executePurchaseCreate(dto, operator);
  }

  // ====================================================================
  // updatePurchase (Koreksi) — VB6 HpsFaktur: delete old + re-insert
  // FrmPembelian.frm lines 2276-3333
  // ====================================================================

  async updatePurchase(id: string, dto: CreatePurchaseDto, operator: string) {
    // Find existing purchase with details
    const existing = await this.prisma.purchaseHeader.findUnique({
      where: { id },
      include: {
        details: true,
      },
    });

    if (!existing) {
      throw new NotFoundException(
        `Pembelian dengan ID ${id} tidak ditemukan`,
      );
    }

    // Check if any detail has been partially sold (remaining !== quantity)
    for (const detail of existing.details) {
      const remaining = new Decimal(detail.remaining.toString());
      const quantity = new Decimal(detail.quantity.toString());
      if (!remaining.eq(quantity)) {
        throw new BadRequestException(
          'Pembelian sudah ada yang terjual, tidak bisa dikoreksi',
        );
      }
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

    if (dto.details.length === 0) {
      throw new BadRequestException(
        'Detail pembelian tidak boleh kosong',
      );
    }

    // Check if the new invoice number conflicts with a different purchase
    if (dto.invoiceNumber !== existing.invoiceNumber) {
      const invoiceConflict = await this.prisma.purchaseHeader.findUnique({
        where: { invoiceNumber: dto.invoiceNumber },
      });
      if (invoiceConflict) {
        throw new ConflictException(
          `Nomor faktur "${dto.invoiceNumber}" sudah digunakan`,
        );
      }
    }

    return this.prisma.$transaction(async (tx) => {
      // Collect affected product IDs from old details
      const oldProductIds = existing.details.map((d) => d.productId);

      // DEV-PUR-01: AP reversal handled by SUM-based recalculation in _executePurchaseCreateInTx
      // No explicit decrement needed — the SUM approach recalculates from all current unpaid invoices

      // Reverse supplier totalPurchases
      await tx.supplier.update({
        where: { id: existing.supplierId },
        data: {
          totalPurchases: {
            decrement: new Decimal(existing.total.toString()).toDecimalPlaces(2).toNumber(),
          },
        },
      });

      // PUR-21: Delete associated kas entries (VB6: HpsFaktur → HapusData "Kas")
      await tx.cashTransaction.deleteMany({
        where: { referenceType: 'purchase', referenceId: id },
      });

      // Delete all details (cascade via DB or manual)
      await tx.purchaseDetail.deleteMany({
        where: { purchaseHeaderId: id },
      });

      // Delete the header
      await tx.purchaseHeader.delete({
        where: { id },
      });

      // Recalculate FIFO stock for each affected product
      for (const productId of [...new Set(oldProductIds)]) {
        const stockSum = await tx.purchaseDetail.aggregate({
          where: { productId, remaining: { gt: 0 } },
          _sum: { remaining: true },
        });
        const fifoStock = new Decimal(stockSum._sum.remaining?.toString() ?? '0');

        await tx.product.update({
          where: { id: productId },
          data: {
            stockActual: fifoStock.toDecimalPlaces(4).toNumber(),
          },
        });
      }

      // Now re-create with corrected data
      return this._executePurchaseCreateInTx(tx, dto, operator);
    });
  }

  // ====================================================================
  // _executePurchaseCreate — shared create logic (opens own transaction)
  // ====================================================================

  private async _executePurchaseCreate(dto: CreatePurchaseDto, operator: string) {
    return this.prisma.$transaction(async (tx) => {
      return this._executePurchaseCreateInTx(tx, dto, operator);
    });
  }

  // ====================================================================
  // _executePurchaseCreateInTx — core create logic (runs inside existing tx)
  // ====================================================================

  private async _executePurchaseCreateInTx(
    tx: any, // Prisma transaction client
    dto: CreatePurchaseDto,
    operator: string,
  ) {
    const purchaseDate = new Date();

    // P1-19: Date backdating validation
    const maxBackdateDays = Number(await this.settingsService.getValue('max_backdate_days', '3650'));
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const minDate = new Date(today);
    minDate.setDate(minDate.getDate() - maxBackdateDays);
    if (purchaseDate < minDate) {
      throw new BadRequestException(
        `Tanggal pembelian tidak boleh lebih dari ${maxBackdateDays} hari yang lalu`,
      );
    }

    const purchaseTime = new Date();
    const downPayment = new Decimal(dto.downPayment ?? 0);
    const warnings: string[] = [];

    // DEV-PUR-10: Auto-generate invoice number if not provided
    let invoiceNumber = dto.invoiceNumber;
    if (!invoiceNumber) {
      invoiceNumber = await this.generatePurchaseInvoiceNumber(tx, purchaseDate);
    }

    // P1-8: Load products for validation
    const productIds = dto.details.map((d) => d.productId);
    const uniqueProductIds = [...new Set(productIds)];
    const products = await tx.product.findMany({
      where: { id: { in: uniqueProductIds } },
      select: { id: true, code: true, name: true },
    });
    type ProductInfo = { id: string; code: string; name: string };
    const productMap = new Map<string, ProductInfo>(
      products.map((p: ProductInfo) => [p.id, p] as const),
    );

    // ----------------------------------------------------------------
    // Fix 1: No header-level tax or discount (VB6 FrmPembelian line 2843)
    // subtotal = sum of line totals, total = subtotal (no header adjustments)
    // ----------------------------------------------------------------

    // Calculate subtotal from detail lines
    let subtotal = new Decimal(0);

    // P1-8: Admin price validation on purchase
    for (const detail of dto.details) {
      const product = productMap.get(detail.productId);
      if (detail.purchasePrice <= 0) {
        throw new BadRequestException(
          `Harga beli harus > 0 untuk produk ${product?.code ?? detail.productId}`,
        );
      }
      if (
        detail.sellPrice !== undefined &&
        detail.sellPrice > 0 &&
        detail.sellPrice < detail.purchasePrice
      ) {
        throw new BadRequestException(
          `Harga jual (${detail.sellPrice}) tidak boleh lebih rendah dari harga beli (${detail.purchasePrice}) untuk produk ${product?.code ?? detail.productId}`,
        );
      }
    }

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

    // total = subtotal — no header-level adjustments (VB6 behavior)
    const total = subtotal;

    // ----------------------------------------------------------------
    // P0-4: Purchase DP Validation (kredit)
    // Reject if kredit and DP >= total (VB6 deviation fix)
    // ----------------------------------------------------------------
    if (dto.purchaseType === 'kredit' && downPayment.gte(total)) {
      throw new BadRequestException(
        'DP tidak boleh >= total untuk pembelian kredit',
      );
    }

    // ----------------------------------------------------------------
    // Fix 2: Settlement — kredit always belum_lunas, non-kredit always lunas
    // ----------------------------------------------------------------
    const settlement: 'lunas' | 'belum_lunas' =
      dto.purchaseType === 'kredit' ? 'belum_lunas' : 'lunas';

    // Create purchase header (taxRate and discount stored as 0 per VB6)
    const header = await tx.purchaseHeader.create({
      data: {
        invoiceNumber: invoiceNumber!,
        purchaseDate,
        supplierId: dto.supplierId,
        purchaseType: dto.purchaseType,
        subtotal: subtotal.toDecimalPlaces(2).toNumber(),
        total: total.toDecimalPlaces(2).toNumber(),
        downPayment: downPayment.toDecimalPlaces(2).toNumber(),
        taxRate: 0,
        discount: 0,
        operator,
        settlement,
        dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
        taxInvoiceNo: dto.taxInvoiceNo ?? null,
      },
    });

    // Create purchase details (FIFO queue entries: remaining = quantity)
    const isValidation = dto.isValidation === true;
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
          isValidated: isValidation,
        },
      });

      // ----------------------------------------------------------------
      // Fix 3: Stock update — use SUM(remaining) from FIFO, not increment
      // VB6 FrmPembelian.frm lines 2749-2762
      // DEV-PUR-18: Validation purchases skip stock update (VB6: Check2=1 path)
      // ----------------------------------------------------------------
      // Update purchasePrice to latest
      await tx.product.update({
        where: { id: detail.productId },
        data: {
          purchasePrice: detail.purchasePrice,
        },
      });

      // DEV-PUR-18: Only update stock for non-validation purchases
      // VB6: validation batches (isValidated=true) are excluded from stock count
      if (!isValidation) {
        // Recalculate stock from FIFO sums (only non-validated batches)
        const stockSum = await tx.purchaseDetail.aggregate({
          where: { productId: detail.productId, remaining: { gt: 0 }, isValidated: false },
          _sum: { remaining: true },
        });
        const fifoStock = new Decimal(stockSum._sum.remaining?.toString() ?? '0');

        await tx.product.update({
          where: { id: detail.productId },
          data: {
            stockActual: fifoStock.toDecimalPlaces(4).toNumber(),
          },
        });
      }

      // DEV-PUR-03: ModalRata2 — FIFO-sum cost price — VB6: FrmPembelian.frm:2742
      // SUM(remaining * netCost) / SUM(remaining) where netCost includes discounts + tax
      const costCalc = await tx.$queryRaw<Array<{ avg_cost: number }>>`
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
        WHERE product_id = ${detail.productId}::uuid AND remaining > 0 AND is_validated = false
      `;
      const newCostPrice = new Decimal(Number(costCalc[0]?.avg_cost ?? 0));

      // B2: Margin calculation from price level 1
      const priceLevel1 = await tx.productPrice.findFirst({
        where: { productId: detail.productId, priceLevel: 1 },
        select: { sellPrice: true },
      });

      let margin = new Decimal(0);
      if (priceLevel1 && newCostPrice.gt(0)) {
        margin = new Decimal(priceLevel1.sellPrice.toString()).div(newCostPrice).minus(1).mul(100);
      }

      // P1-9: Margin check
      if (margin.gt(0)) {
        const minimumMargin = Number(await this.settingsService.getValue('minimum_margin', '5'));
        if (margin.lt(minimumMargin)) {
          const prodInfo = await tx.product.findUnique({
            where: { id: detail.productId },
            select: { code: true },
          });
          warnings.push(
            `Margin barang "${prodInfo?.code}" (${margin.toFixed(2)}%) di bawah minimum (${minimumMargin}%)`,
          );
        }
      }

      await tx.product.update({
        where: { id: detail.productId },
        data: {
          costPrice: newCostPrice.toDecimalPlaces(2).toNumber(),
          margin: margin.toDecimalPlaces(2).toNumber(),
        },
      });

      // DEV-PUR-04: Update sell price on purchase — VB6: FrmPembelian.frm:2760-2762
      if (detail.sellPrice !== undefined && detail.sellPrice > 0) {
        // Update product price level 1 (main sell price)
        await tx.productPrice.upsert({
          where: {
            productId_priceLevel: {
              productId: detail.productId,
              priceLevel: 1,
            },
          },
          update: { sellPrice: detail.sellPrice },
          create: {
            productId: detail.productId,
            priceLevel: 1,
            sellPrice: detail.sellPrice,
          },
        });

        // Recalculate margin with new sell price
        if (newCostPrice.gt(0)) {
          margin = new Decimal(detail.sellPrice).div(newCostPrice).minus(1).mul(100);
          await tx.product.update({
            where: { id: detail.productId },
            data: {
              margin: margin.toDecimalPlaces(2).toNumber(),
            },
          });
        }
      }

      // DEV-PUR-11: Update price levels 2-5 when sellPrices array provided
      if (detail.sellPrices?.length) {
        for (const sp of detail.sellPrices) {
          await tx.productPrice.upsert({
            where: {
              productId_priceLevel: {
                productId: detail.productId,
                priceLevel: sp.priceLevel,
              },
            },
            update: { sellPrice: sp.sellPrice },
            create: {
              productId: detail.productId,
              priceLevel: sp.priceLevel,
              sellPrice: sp.sellPrice,
            },
          });
        }
      }

      // DEV-P1-01: Warn if any sell price level is below net cost
      if (newCostPrice.gt(0)) {
        const allPrices = await tx.productPrice.findMany({
          where: { productId: detail.productId },
          select: { priceLevel: true, sellPrice: true },
        });
        const prodInfo = await tx.product.findUnique({
          where: { id: detail.productId },
          select: { code: true },
        });
        for (const pp of allPrices) {
          if (new Decimal(pp.sellPrice).gt(0) && new Decimal(pp.sellPrice).lt(newCostPrice)) {
            warnings.push(
              `Harga jual level ${pp.priceLevel} barang "${prodInfo?.code}" (${pp.sellPrice}) lebih rendah dari harga pokok (${newCostPrice.toDecimalPlaces(2)})`,
            );
          }
        }
      }

      // B6: Packaging margin cascade — walk UP parentProductCode chain
      // VB6: purchasing DUS (child) auto-updates PCS (parent) prices
      // parent purchasePrice = child purchasePrice / packQty
      // parent sellPrice = child sellPrice / packQty
      let cascadeProductId = detail.productId;
      let cascadeCostPrice = newCostPrice;
      let cascadeMargin = margin;
      let cascadePurchasePrice = new Decimal(detail.purchasePrice);

      // Get current product's sell price for cascade
      const cascadeSellPriceRec = await tx.productPrice.findFirst({
        where: { productId: detail.productId, priceLevel: 1 },
        select: { sellPrice: true },
      });
      let cascadeSellPrice = cascadeSellPriceRec
        ? new Decimal(cascadeSellPriceRec.sellPrice.toString())
        : new Decimal(0);

      // eslint-disable-next-line no-constant-condition
      while (true) {
        const cascadeProduct = await tx.product.findUnique({
          where: { id: cascadeProductId },
          select: { parentProductCode: true, packQuantity: true },
        });
        if (!cascadeProduct?.parentProductCode) break;

        const parentProduct2 = await tx.product.findFirst({
          where: { code: cascadeProduct.parentProductCode, isActive: true },
          select: { id: true, code: true, margin: true },
        });
        if (!parentProduct2) break;

        const packQty = new Decimal(cascadeProduct.packQuantity?.toString() ?? '1');
        const parentCostPrice = cascadeCostPrice.div(packQty).toDecimalPlaces(2);
        const parentPurchasePrice = cascadePurchasePrice.div(packQty).toDecimalPlaces(2);
        const parentSellPrice = cascadeSellPrice.gt(0)
          ? cascadeSellPrice.div(packQty).toDecimalPlaces(0)
          : new Decimal(0);

        // PUR-29: Preserve existing non-zero margin (VB6: don't overwrite manual margin)
        const existingMargin = new Decimal(parentProduct2.margin?.toString() ?? '0');
        const parentMargin = parentSellPrice.gt(0) && parentCostPrice.gt(0)
          ? parentSellPrice.div(parentCostPrice).minus(1).mul(100).toDecimalPlaces(2)
          : existingMargin.gt(0)
            ? existingMargin
            : cascadeMargin.mul(1.5).toDecimalPlaces(2);

        await tx.product.update({
          where: { id: parentProduct2.id },
          data: {
            costPrice: parentCostPrice.toNumber(),
            purchasePrice: parentPurchasePrice.toNumber(),
            margin: parentMargin.toNumber(),
          },
        });

        // Upsert parent sellPrice (priceLevel 1)
        if (parentSellPrice.gt(0)) {
          await tx.productPrice.upsert({
            where: {
              productId_priceLevel: { productId: parentProduct2.id, priceLevel: 1 },
            },
            update: { sellPrice: parentSellPrice.toNumber() },
            create: {
              productId: parentProduct2.id,
              priceLevel: 1,
              sellPrice: parentSellPrice.toNumber(),
            },
          });
        }

        // Move up the chain
        cascadeProductId = parentProduct2.id;
        cascadeCostPrice = parentCostPrice;
        cascadeMargin = parentMargin;
        cascadePurchasePrice = parentPurchasePrice;
        cascadeSellPrice = parentSellPrice;
      }

      // DEV-PUR-06: Auto packaging conversion after purchase
      // If purchased product has children (by code), recalculate child stock
      try {
        const parentProduct = await tx.product.findUnique({
          where: { id: detail.productId },
          select: { code: true },
        });

        if (parentProduct?.code) {
          const children = await tx.product.findMany({
            where: { parentProductCode: parentProduct.code },
            select: { id: true },
          });

          for (const child of children) {
            const childStockSum = await tx.purchaseDetail.aggregate({
              where: { productId: child.id, remaining: { gt: 0 } },
              _sum: { remaining: true },
            });
            const childFifoStock = new Decimal(childStockSum._sum.remaining?.toString() ?? '0');

            await tx.product.update({
              where: { id: child.id },
              data: { stockActual: childFifoStock.toDecimalPlaces(4).toNumber() },
            });
          }
        }
      } catch (e: any) {
        this.logger.warn(`Packaging conversion skipped for ${detail.productId}: ${e?.message}`);
      }
    }

    // A2: SUM-based AP recalculation using helper (VB6 alignment)
    if (dto.purchaseType === 'kredit') {
      await recalculateSupplierAp(tx, dto.supplierId);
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

    // B8: Kas keluar for tunai purchases — optional gate (VB6: FrmPembelian.frm:2859-2869)
    if (dto.purchaseType === 'tunai' && dto.createKasEntry === true) {
      await this.financeService.createCashEntryInTx(tx, {
        date: purchaseDate,
        direction: 'keluar',
        amount: total.toDecimalPlaces(2).toNumber(),
        description: `Pembelian tunai ${invoiceNumber}`,
        operator,
        referenceType: 'purchase',
        referenceId: header.id,
      });
    }

    // DEV-PUR-12: Kas keluar for kredit DP — VB6: FrmPembelian Check1 checkbox
    if (dto.purchaseType === 'kredit' && downPayment.gt(0) && dto.createKasEntry === true) {
      await this.financeService.createCashEntryInTx(tx, {
        date: purchaseDate,
        direction: 'keluar',
        amount: downPayment.toDecimalPlaces(2).toNumber(),
        description: `Uang muka pembelian ${invoiceNumber}`,
        operator,
        referenceType: 'purchase',
        referenceId: header.id,
      });
    }

    this.logger.log(
      `Pembelian ${invoiceNumber} berhasil dibuat oleh ${operator} — total: ${total.toDecimalPlaces(2)}`,
    );

    // Return the created purchase with details
    const result = await tx.purchaseHeader.findUnique({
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

    // DEV-P1-01: Attach warnings to response (not a hard block)
    if (warnings.length > 0) {
      (result as any).warnings = warnings;
    }

    return result;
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

  // ====================================================================
  // validateDetail — mark a purchase detail as validated (DEV-PUR-09)
  // VB6: supervisor confirmation before inventory is permanently affected
  // ====================================================================

  // ====================================================================
  // DEV-PUR-10: generatePurchaseInvoiceNumber — PB-YYMMDDNNNN
  // ====================================================================

  private async generatePurchaseInvoiceNumber(
    tx: any,
    purchaseDate: Date,
  ): Promise<string> {
    const dateStr = purchaseDate.toISOString().slice(2, 10).replace(/-/g, '');
    const prefixSetting = await this.settingsService.getValue('prefix_purchase_invoice', 'NB');
    const prefix = `${prefixSetting}-${dateStr}`;

    const lastPurchase = await tx.purchaseHeader.findFirst({
      where: { invoiceNumber: { startsWith: prefix } },
      orderBy: { invoiceNumber: 'desc' },
      select: { invoiceNumber: true },
    });

    let seq = 1;
    if (lastPurchase) {
      const lastSeq = parseInt(lastPurchase.invoiceNumber.slice(-4) || '0', 10);
      seq = lastSeq + 1;
    }

    return `${prefix}${seq.toString().padStart(4, '0')}`;
  }

  async validateDetail(purchaseId: string, detailId: string) {
    // Verify the purchase exists
    const purchase = await this.prisma.purchaseHeader.findUnique({
      where: { id: purchaseId },
      select: { id: true },
    });

    if (!purchase) {
      throw new NotFoundException(
        `Pembelian dengan ID ${purchaseId} tidak ditemukan`,
      );
    }

    // Verify the detail exists and belongs to this purchase
    const detail = await this.prisma.purchaseDetail.findFirst({
      where: {
        id: detailId,
        purchaseHeaderId: purchaseId,
      },
    });

    if (!detail) {
      throw new NotFoundException(
        `Detail pembelian dengan ID ${detailId} tidak ditemukan pada faktur ini`,
      );
    }

    if (detail.isValidated) {
      throw new BadRequestException(
        'Detail pembelian sudah divalidasi sebelumnya',
      );
    }

    // Update isValidated to true
    const updated = await this.prisma.purchaseDetail.update({
      where: { id: detailId },
      data: { isValidated: true },
      include: {
        product: {
          select: { id: true, code: true, name: true, unit: true },
        },
      },
    });

    this.logger.log(
      `Detail pembelian ${detailId} pada faktur ${purchaseId} berhasil divalidasi`,
    );

    return updated;
  }

  // ====================================================================
  // P2-GAP-06: DELETE — delete purchase with full FIFO reversal
  // super_admin only; rejects if any items have been partially sold
  // ====================================================================
  async deletePurchase(id: string) {
    const existing = await this.prisma.purchaseHeader.findUnique({
      where: { id },
      include: { details: true },
    });

    if (!existing) {
      throw new NotFoundException(`Pembelian dengan ID ${id} tidak ditemukan`);
    }

    // Check if any detail has been partially sold (remaining !== quantity)
    for (const detail of existing.details) {
      const remaining = new Decimal(detail.remaining.toString());
      const quantity = new Decimal(detail.quantity.toString());
      if (!remaining.eq(quantity)) {
        throw new BadRequestException(
          'Pembelian sudah ada yang terjual, tidak bisa dihapus',
        );
      }
    }

    return this.prisma.$transaction(async (tx) => {
      const oldProductIds = existing.details.map((d) => d.productId);

      // Reverse supplier totalPurchases
      await tx.supplier.update({
        where: { id: existing.supplierId },
        data: {
          totalPurchases: {
            decrement: new Decimal(existing.total.toString())
              .toDecimalPlaces(2)
              .toNumber(),
          },
        },
      });

      // Delete associated kas entries
      await tx.cashTransaction.deleteMany({
        where: { referenceType: 'purchase', referenceId: id },
      });

      // Delete all details
      await tx.purchaseDetail.deleteMany({
        where: { purchaseHeaderId: id },
      });

      // Delete the header
      await tx.purchaseHeader.delete({ where: { id } });

      // Recalculate FIFO stock for each affected product
      for (const productId of [...new Set(oldProductIds)]) {
        const sumResult = await tx.purchaseDetail.aggregate({
          where: { productId },
          _sum: { remaining: true },
        });
        const stockActual = Number(sumResult._sum.remaining ?? 0);
        await tx.product.update({
          where: { id: productId },
          data: { stockActual },
        });
      }

      // Recalculate supplier AP
      await recalculateSupplierAp(tx, existing.supplierId);

      this.logger.log(`Pembelian ${existing.invoiceNumber} (${id}) dihapus`);
    });
  }
}
