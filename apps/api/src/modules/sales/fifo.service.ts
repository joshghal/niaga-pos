import { Injectable, Logger } from '@nestjs/common';
import Decimal from 'decimal.js';
import { PrismaService } from '../../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';

export interface FifoAllocation {
  purchaseDetailId: string;
  productId: string;
  quantity: Decimal;
  costPrice: Decimal; // Net cost after multi-discount
  purchasePrice: Decimal; // Raw purchase price
}

export interface FifoResult {
  allocations: FifoAllocation[];
  totalCost: Decimal;
}

@Injectable()
export class FifoService {
  private readonly logger = new Logger(FifoService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly settingsService: SettingsService,
  ) {}

  /**
   * Consume FIFO batches for a product within a Prisma interactive transaction.
   * Uses SELECT ... FOR UPDATE to prevent concurrent overselling.
   *
   * @param tx - Prisma transaction client
   * @param productId - Product UUID
   * @param quantityNeeded - How many units to sell
   * @returns FifoResult with allocations and total cost
   * @throws Error if insufficient stock
   */
  async consumeFifo(
    tx: any, // Prisma transaction client (Prisma.TransactionClient)
    productId: string,
    quantityNeeded: Decimal,
  ): Promise<FifoResult> {
    // 1. Lock FIFO rows for this product -- other transactions WAIT here.
    //    This prevents the race condition that existed in the VB6 system.
    // Fix 24: VB6 MdlPenjualan.bas:228 — only consume non-validated batches (validasi=false)
    const batches = await tx.$queryRaw`
      SELECT id, purchase_price, remaining,
             discount_1, discount_2, discount_3, discount_4, tax_pct
      FROM purchase_details
      WHERE product_id = ${productId}::uuid
        AND remaining > 0
        AND is_validated = false
      ORDER BY purchase_date ASC, purchase_time ASC
      FOR UPDATE
    `;

    const allocations: FifoAllocation[] = [];
    let remainingToSell = new Decimal(quantityNeeded);
    let totalCost = new Decimal(0);

    // A4: Read include_tax_in_cost setting once before the loop
    const includeTax = await this.settingsService.getTypedValue<boolean>('include_tax_in_cost', true);

    for (const batch of batches as any[]) {
      if (remainingToSell.lte(0)) break;

      const batchRemaining = new Decimal(batch.remaining);
      const consumed = Decimal.min(batchRemaining, remainingToSell);

      // Calculate net cost price using multi-discount formula:
      // cost = purchasePrice * (1 - d1/100) * (1 - d2/100) * (1 - d3/100) * (1 - d4/100)
      // NOTE: tax is NOT included in cost price (it's tracked separately)
      const costPrice = new Decimal(batch.purchase_price)
        .mul(
          new Decimal(1).minus(
            new Decimal(batch.discount_1 || 0).div(100),
          ),
        )
        .mul(
          new Decimal(1).minus(
            new Decimal(batch.discount_2 || 0).div(100),
          ),
        )
        .mul(
          new Decimal(1).minus(
            new Decimal(batch.discount_3 || 0).div(100),
          ),
        )
        .mul(
          new Decimal(1).minus(
            new Decimal(batch.discount_4 || 0).div(100),
          ),
        )
        .toDecimalPlaces(2);

      // A4: Include tax in cost if setting is true
      let finalCostPrice = costPrice;
      if (includeTax) {
        const taxPct = new Decimal(batch.tax_pct || 0);
        if (taxPct.gt(0)) {
          finalCostPrice = costPrice.mul(new Decimal(1).plus(taxPct.div(100))).toDecimalPlaces(2);
        }
      }

      allocations.push({
        purchaseDetailId: batch.id,
        productId,
        quantity: consumed,
        costPrice: finalCostPrice,
        purchasePrice: new Decimal(batch.purchase_price),
      });

      totalCost = totalCost.plus(finalCostPrice.mul(consumed));

      // Deduct from batch
      const newRemaining = batchRemaining.minus(consumed);
      await tx.$executeRaw`
        UPDATE purchase_details
        SET remaining = ${newRemaining.toNumber()}
        WHERE id = ${batch.id}::uuid
      `;

      remainingToSell = remainingToSell.minus(consumed);
    }

    if (remainingToSell.gt(0)) {
      throw new Error(
        `Stok tidak cukup untuk produk ${productId}. Kurang ${remainingToSell.toFixed(4)} unit.`,
      );
    }

    // E1: Reconcile product stock from FIFO sums
    // Fix 24: Only count non-validated batches in stock reconciliation
    const stockSum = await tx.$queryRaw`
      SELECT COALESCE(SUM(remaining), 0) as total_remaining
      FROM purchase_details
      WHERE product_id = ${productId}::uuid
        AND remaining > 0
        AND is_validated = false
    `;
    const fifoStock = new Decimal((stockSum as any[])[0]?.total_remaining ?? 0);
    await tx.product.update({
      where: { id: productId },
      data: { stockActual: fifoStock.toNumber() },
    });

    return { allocations, totalCost };
  }

  /**
   * Reverse FIFO consumption (for sale returns / cancellations).
   * Restores the `remaining` on the original purchase batch.
   */
  async reverseFifo(
    tx: any,
    purchaseDetailId: string,
    quantityToRestore: Decimal,
  ): Promise<void> {
    const detail = await tx.purchaseDetail.findUnique({
      where: { id: purchaseDetailId },
      select: { productId: true },
    });

    await tx.$executeRaw`
      UPDATE purchase_details
      SET remaining = remaining + ${quantityToRestore.toNumber()}
      WHERE id = ${purchaseDetailId}::uuid
    `;

    // E1: Reconcile stock after reversal
    // Fix 24: Only count non-validated batches in stock reconciliation
    if (detail) {
      const stockSum = await tx.$queryRaw`
        SELECT COALESCE(SUM(remaining), 0) as total_remaining
        FROM purchase_details
        WHERE product_id = ${detail.productId}::uuid
          AND remaining > 0
          AND is_validated = false
      `;
      const fifoStock = new Decimal((stockSum as any[])[0]?.total_remaining ?? 0);
      await tx.product.update({
        where: { id: detail.productId },
        data: { stockActual: fifoStock.toNumber() },
      });
    }
  }
}
