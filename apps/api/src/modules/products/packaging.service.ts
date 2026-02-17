import { Injectable, Logger } from '@nestjs/common';
import Decimal from 'decimal.js';
import { PrismaService } from '../../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';

interface ConversionChainLink {
  productId: string;
  code: string;
  packQty: Decimal;
  stockActual: Decimal;
}

@Injectable()
export class PackagingService {
  private readonly logger = new Logger(PackagingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly settingsService: SettingsService,
  ) {}

  /**
   * Bidirectional parent lookup.
   * Direction 1 (child→parent): child.parentProductCode points to parent code.
   * Direction 2 (VB6: parent→child): parent.parentProductCode = child.code.
   */
  private async findParentProduct(
    tx: any,
    childProduct: { id: string; code: string; parentProductCode: string | null; packQuantity: any },
  ): Promise<{ parentId: string; parentCode: string; packQty: Decimal; parentStock: Decimal } | null> {
    // Direction 1: child.parentProductCode → find parent
    if (childProduct.parentProductCode) {
      const parent = await tx.product.findUnique({
        where: { code: childProduct.parentProductCode },
        select: { id: true, code: true, stockActual: true, isActive: true },
      });
      if (parent && parent.isActive) {
        return {
          parentId: parent.id,
          parentCode: parent.code,
          packQty: new Decimal(childProduct.packQuantity),
          parentStock: new Decimal(parent.stockActual),
        };
      }
    }

    // Direction 2 (VB6): find product WHERE parentProductCode = child.code
    const parent = await tx.product.findFirst({
      where: { parentProductCode: childProduct.code, isActive: true },
      select: { id: true, code: true, packQuantity: true, stockActual: true },
    });
    if (parent && new Decimal(parent.packQuantity).gt(1)) {
      return {
        parentId: parent.id,
        parentCode: parent.code,
        packQty: new Decimal(parent.packQuantity),
        parentStock: new Decimal(parent.stockActual),
      };
    }

    return null;
  }

  /**
   * Walk up the packaging chain (PCS → DUS → KARTON) with circular reference guard.
   * Supports both data directions via bidirectional lookup at each level.
   */
  private async findConversionChain(
    tx: any,
    childCode: string,
    maxDepth = 10,
  ): Promise<ConversionChainLink[]> {
    const chain: ConversionChainLink[] = [];
    let currentCode = childCode;
    const visited = new Set<string>();

    while (chain.length < maxDepth) {
      if (visited.has(currentCode)) {
        this.logger.warn(`Circular packaging reference detected at ${currentCode}`);
        break;
      }
      visited.add(currentCode);

      // Reverse lookup: find product that breaks INTO currentCode
      const parent = await tx.product.findFirst({
        where: { parentProductCode: currentCode, isActive: true },
        select: { id: true, code: true, packQuantity: true, stockActual: true },
      });

      if (parent && new Decimal(parent.packQuantity).gt(1)) {
        chain.push({
          productId: parent.id,
          code: parent.code,
          packQty: new Decimal(parent.packQuantity),
          stockActual: new Decimal(parent.stockActual),
        });
        currentCode = parent.code;
        continue;
      }

      // Forward lookup fallback (only at first level to support child→parent direction)
      if (chain.length === 0) {
        const currentProduct = await tx.product.findFirst({
          where: { code: currentCode },
          select: { parentProductCode: true, packQuantity: true },
        });
        if (currentProduct?.parentProductCode) {
          const forwardParent = await tx.product.findFirst({
            where: { code: currentProduct.parentProductCode, isActive: true },
            select: { id: true, code: true, stockActual: true },
          });
          if (forwardParent) {
            chain.push({
              productId: forwardParent.id,
              code: forwardParent.code,
              packQty: new Decimal(currentProduct.packQuantity),
              stockActual: new Decimal(forwardParent.stockActual),
            });
            currentCode = forwardParent.code;
            continue;
          }
        }
      }

      break;
    }

    return chain;
  }

  /**
   * Check if a product can get additional stock by converting parent packaging.
   * Walks up the parent chain via bidirectional lookup + multi-level chain.
   * VB6 ref: StokBesar()
   */
  async checkConvertibleStock(
    tx: any,
    productId: string,
    needed: Decimal,
  ): Promise<{ canConvert: boolean; parentProductId?: string; packQuantity?: Decimal; parentStock?: Decimal }> {
    // BUG-5: Check retail mode setting
    const retailMode = await this.settingsService.getValue('enable_retail_mode', 'false');
    if (retailMode === 'true') {
      return { canConvert: false };
    }

    const child = await tx.product.findUnique({
      where: { id: productId },
      select: { id: true, code: true, parentProductCode: true, packQuantity: true, stockActual: true },
    });

    if (!child) return { canConvert: false };

    const currentStock = new Decimal(child.stockActual);
    if (currentStock.gte(needed)) return { canConvert: false };

    const chain = await this.findConversionChain(tx, child.code);
    if (chain.length === 0) return { canConvert: false };

    // Calculate cumulative available stock across all chain levels (VB6 StokBesar pattern)
    let cumulativeStock = currentStock;
    let cumulativeMultiplier = new Decimal(1);

    for (const parent of chain) {
      cumulativeMultiplier = cumulativeMultiplier.mul(parent.packQty);
      cumulativeStock = cumulativeStock.plus(parent.stockActual.mul(cumulativeMultiplier));
      if (cumulativeStock.gte(needed)) {
        return {
          canConvert: true,
          parentProductId: chain[0].productId,
          packQuantity: chain[0].packQty,
          parentStock: chain[0].stockActual,
        };
      }
    }

    return { canConvert: false };
  }

  /**
   * Convert parent packaging into child units.
   * Splits parent product FIFO batches -> creates child FIFO batches.
   * Supports multi-level chain (KARTON → DUS → PCS).
   * VB6 ref: KonversiLagi() / AmbilStok()
   */
  async convertPackaging(
    tx: any,
    productId: string,
    needed: Decimal,
  ): Promise<void> {
    // BUG-5: Retail mode check
    const retailMode = await this.settingsService.getValue('enable_retail_mode', 'false');
    if (retailMode === 'true') return;

    const child = await tx.product.findUnique({
      where: { id: productId },
      select: { id: true, code: true, parentProductCode: true, packQuantity: true, stockActual: true },
    });

    if (!child) return;

    const currentStock = new Decimal(child.stockActual);
    const deficit = needed.minus(currentStock);
    if (deficit.lte(0)) return;

    const chain = await this.findConversionChain(tx, child.code);
    if (chain.length === 0) return;

    // Convert through the chain, starting from highest level if needed
    await this.convertChain(tx, productId, child.code, chain, deficit);
  }

  /**
   * Recursively convert through the packaging chain.
   * If immediate parent has insufficient stock, recursively convert from higher levels first.
   */
  private async convertChain(
    tx: any,
    childProductId: string,
    childCode: string,
    chain: ConversionChainLink[],
    deficit: Decimal,
  ): Promise<void> {
    const immediateParent = chain[0];
    const packQty = immediateParent.packQty;

    // Refresh parent stock (may have changed from higher-level conversion)
    const parentProduct = await tx.product.findUnique({
      where: { id: immediateParent.productId },
      select: { stockActual: true },
    });
    if (!parentProduct) return;

    const parentStock = new Decimal(parentProduct.stockActual);
    const parentsNeeded = deficit.div(packQty).ceil();

    // If immediate parent has insufficient stock, try to fill from higher levels
    if (parentsNeeded.gt(parentStock) && chain.length > 1) {
      const parentDeficit = parentsNeeded.minus(parentStock);
      await this.convertChain(
        tx,
        immediateParent.productId,
        immediateParent.code,
        chain.slice(1),
        parentDeficit,
      );
    }

    // Now convert immediate parent → child
    await this.performConversion(tx, immediateParent.productId, childProductId, parentsNeeded, packQty);
  }

  /**
   * Perform single-level FIFO-based conversion from parent to child product.
   * BUG-2 FIX: isValidated filter on parent batches.
   * BUG-3 FIX: E1 SUM-based stock reconciliation.
   * BUG-6 FIX: Collision-safe NK- invoice numbers.
   */
  private async performConversion(
    tx: any,
    parentProductId: string,
    childProductId: string,
    parentsToConvert: Decimal,
    packQty: Decimal,
  ): Promise<void> {
    // BUG-2 FIX: Add is_validated = false filter
    const parentBatches = await tx.$queryRaw`
      SELECT id, purchase_price, remaining,
             discount_1, discount_2, discount_3, discount_4, tax_pct,
             purchase_date, purchase_time, purchase_header_id
      FROM purchase_details
      WHERE product_id = ${parentProductId}::uuid
        AND remaining > 0
        AND is_validated = false
      ORDER BY purchase_date ASC, purchase_time ASC
      FOR UPDATE
    `;

    const batches = parentBatches as any[];
    if (batches.length === 0) return;

    let remainingToConvert = new Decimal(parentsToConvert);

    // BUG-6 FIX: Collision-safe konversi invoice number
    const konversiHeaderId = await this.createKonversiHeader(tx, batches);

    for (const batch of batches) {
      if (remainingToConvert.lte(0)) break;

      const batchRemaining = new Decimal(batch.remaining);
      const consumed = Decimal.min(batchRemaining, remainingToConvert);

      // Reduce parent batch
      await tx.$executeRaw`
        UPDATE purchase_details
        SET remaining = remaining - ${consumed.toNumber()}
        WHERE id = ${batch.id}::uuid
      `;

      // Create child batch (cost per unit / packQty)
      const childQty = consumed.mul(packQty);
      const childPrice = new Decimal(batch.purchase_price).div(packQty).toDecimalPlaces(2);

      await tx.purchaseDetail.create({
        data: {
          purchaseHeaderId: konversiHeaderId ?? batch.purchase_header_id,
          productId: childProductId,
          purchasePrice: childPrice.toNumber(),
          quantity: childQty.toNumber(),
          remaining: childQty.toNumber(),
          discount1: Number(batch.discount_1 || 0),
          discount2: Number(batch.discount_2 || 0),
          discount3: Number(batch.discount_3 || 0),
          discount4: Number(batch.discount_4 || 0),
          taxPct: Number(batch.tax_pct || 0),
          originTaxPct: Number(batch.tax_pct || 0),
          purchaseDate: batch.purchase_date,
          purchaseTime: batch.purchase_time,
          origin: 'packaging_conversion',
          isValidated: false,
        },
      });

      remainingToConvert = remainingToConvert.minus(consumed);
    }

    // BUG-3 FIX: E1 SUM-based stock reconciliation for BOTH products
    for (const pid of [parentProductId, childProductId]) {
      const agg = await tx.purchaseDetail.aggregate({
        where: { productId: pid, remaining: { gt: 0 }, isValidated: false },
        _sum: { remaining: true },
      });
      await tx.product.update({
        where: { id: pid },
        data: { stockActual: new Decimal(agg._sum.remaining ?? 0).toNumber() },
      });
    }

    const actualConverted = parentsToConvert.minus(remainingToConvert);
    this.logger.log(
      `Konversi kemasan: ${actualConverted} unit parent → ${actualConverted.mul(packQty)} unit child`,
    );
  }

  /**
   * BUG-6 FIX: Create konversi PurchaseHeader with collision-safe invoice number.
   * Uses FOR UPDATE lock on existing NK- headers to prevent duplicates.
   */
  private async createKonversiHeader(
    tx: any,
    parentBatches: any[],
  ): Promise<string | null> {
    const firstBatch = parentBatches[0];
    if (!firstBatch?.purchase_header_id) return null;

    const parentHeader = await tx.purchaseHeader.findUnique({
      where: { id: firstBatch.purchase_header_id },
      select: { supplierId: true },
    });
    if (!parentHeader) return null;

    const invoiceNumber = await this.generateKonversiInvoiceNumber(tx, new Date());

    const konversiHeader = await tx.purchaseHeader.create({
      data: {
        invoiceNumber,
        purchaseDate: new Date(),
        purchaseType: 'konversi',
        supplierId: parentHeader.supplierId,
        total: 0,
        settlement: 'lunas',
        operator: 'system',
      },
    });

    return konversiHeader.id;
  }

  /**
   * BUG-6 FIX: Generate collision-safe NK-DDMMYY#### invoice number.
   * Uses FOR UPDATE to serialize concurrent access.
   */
  private async generateKonversiInvoiceNumber(tx: any, date: Date): Promise<string> {
    const dd = String(date.getDate()).padStart(2, '0');
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const yy = String(date.getFullYear()).slice(-2);
    const prefix = `NK-${dd}${mm}${yy}`;

    const result = await tx.$queryRaw`
      SELECT invoice_number FROM purchase_headers
      WHERE invoice_number LIKE ${prefix + '%'}
      ORDER BY invoice_number DESC LIMIT 1
      FOR UPDATE
    ` as any[];

    let seq = 1;
    if (result.length > 0) {
      const lastNum = result[0].invoice_number;
      const seqPart = lastNum.slice(prefix.length);
      const parsed = parseInt(seqPart, 10);
      if (!isNaN(parsed)) seq = parsed + 1;
    }

    return `${prefix}${seq.toString().padStart(4, '0')}`;
  }
}
