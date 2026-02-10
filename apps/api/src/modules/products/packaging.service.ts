import { Injectable, Logger } from '@nestjs/common';
import Decimal from 'decimal.js';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class PackagingService {
  private readonly logger = new Logger(PackagingService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Check if a product can get additional stock by converting parent packaging.
   * Walks up the parent chain via parentProductCode + packQuantity.
   */
  async checkConvertibleStock(
    tx: any,
    productId: string,
    needed: Decimal,
  ): Promise<{ canConvert: boolean; parentProductId?: string; packQuantity?: Decimal; parentStock?: Decimal }> {
    const product = await tx.product.findUnique({
      where: { id: productId },
      select: { parentProductCode: true, packQuantity: true, stockActual: true },
    });

    if (!product || !product.parentProductCode) {
      return { canConvert: false };
    }

    const parent = await tx.product.findUnique({
      where: { code: product.parentProductCode },
      select: { id: true, stockActual: true },
    });

    if (!parent) {
      return { canConvert: false };
    }

    const packQty = new Decimal(product.packQuantity);
    const parentStock = new Decimal(parent.stockActual);
    const currentChildStock = new Decimal(product.stockActual);
    const deficit = needed.minus(currentChildStock);

    if (deficit.lte(0)) {
      return { canConvert: false }; // no need to convert
    }

    // How many parent units needed? ceil(deficit / packQty)
    const parentsNeeded = deficit.div(packQty).ceil();

    if (parentsNeeded.gt(parentStock)) {
      return { canConvert: false }; // not enough parent stock
    }

    return {
      canConvert: true,
      parentProductId: parent.id,
      packQuantity: packQty,
      parentStock,
    };
  }

  /**
   * Convert parent packaging into child units.
   * Splits parent product FIFO batches -> creates child FIFO batches.
   */
  async convertPackaging(
    tx: any,
    productId: string,
    needed: Decimal,
  ): Promise<void> {
    const product = await tx.product.findUnique({
      where: { id: productId },
      select: { id: true, parentProductCode: true, packQuantity: true, stockActual: true },
    });

    if (!product || !product.parentProductCode) return;

    const parent = await tx.product.findUnique({
      where: { code: product.parentProductCode },
      select: { id: true, stockActual: true },
    });

    if (!parent) return;

    const packQty = new Decimal(product.packQuantity);
    const currentChildStock = new Decimal(product.stockActual);
    const deficit = needed.minus(currentChildStock);

    if (deficit.lte(0)) return;

    const parentsNeeded = deficit.div(packQty).ceil();
    const parentStock = new Decimal(parent.stockActual);

    if (parentsNeeded.gt(parentStock)) return;

    // Consume parent FIFO batches
    const parentBatches = await tx.$queryRaw`
      SELECT id, purchase_price, remaining,
             discount_1, discount_2, discount_3, discount_4, tax_pct,
             purchase_date, purchase_time, purchase_header_id
      FROM purchase_details
      WHERE product_id = ${parent.id}::uuid
        AND remaining > 0
      ORDER BY purchase_date ASC, purchase_time ASC
      FOR UPDATE
    `;

    let remainingToConvert = new Decimal(parentsNeeded);

    // DEV-P0-02: Create konversi PurchaseHeader audit record
    // Use supplier from first consumed parent batch's purchase header
    const firstBatch = (parentBatches as any[])[0];
    let konversiHeaderId: string | null = null;
    if (firstBatch?.purchase_header_id) {
      const parentHeader = await tx.purchaseHeader.findUnique({
        where: { id: firstBatch.purchase_header_id },
        select: { supplierId: true },
      });
      if (parentHeader) {
        const konversiHeader = await tx.purchaseHeader.create({
          data: {
            invoiceNumber: `NK-${Date.now()}`,
            purchaseDate: new Date(),
            purchaseType: 'konversi',
            supplierId: parentHeader.supplierId,
            total: 0,
            settlement: 'lunas',
            operator: 'system',
          },
        });
        konversiHeaderId = konversiHeader.id;
      }
    }

    for (const batch of parentBatches as any[]) {
      if (remainingToConvert.lte(0)) break;

      const batchRemaining = new Decimal(batch.remaining);
      const consumed = Decimal.min(batchRemaining, remainingToConvert);

      // Reduce parent batch
      await tx.$executeRaw`
        UPDATE purchase_details
        SET remaining = remaining - ${consumed.toNumber()}
        WHERE id = ${batch.id}::uuid
      `;

      // Create child batch (same cost per unit / packQty)
      const childQty = consumed.mul(packQty);
      const childPrice = new Decimal(batch.purchase_price).div(packQty).toDecimalPlaces(2);

      await tx.purchaseDetail.create({
        data: {
          purchaseHeaderId: konversiHeaderId ?? batch.purchase_header_id,
          productId: productId,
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
        },
      });

      remainingToConvert = remainingToConvert.minus(consumed);
    }

    // Update stock
    const actualConverted = parentsNeeded.minus(remainingToConvert);
    const childStockAdded = actualConverted.mul(packQty);

    await tx.product.update({
      where: { id: parent.id },
      data: { stockActual: { decrement: actualConverted.toNumber() } },
    });

    await tx.product.update({
      where: { id: productId },
      data: { stockActual: { increment: childStockAdded.toNumber() } },
    });

    this.logger.log(
      `Konversi kemasan: ${actualConverted} unit parent -> ${childStockAdded} unit child untuk produk ${productId}`,
    );
  }
}
