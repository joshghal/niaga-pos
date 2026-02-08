import { Injectable, Logger } from '@nestjs/common';
import Decimal from 'decimal.js';
import { PrismaService } from '../../prisma/prisma.service';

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

  constructor(private readonly prisma: PrismaService) {}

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
    const batches = await tx.$queryRaw`
      SELECT id, purchase_price, remaining,
             discount_1, discount_2, discount_3, discount_4, tax_pct
      FROM purchase_details
      WHERE product_id = ${productId}::uuid
        AND remaining > 0
      ORDER BY purchase_date ASC, purchase_time ASC
      FOR UPDATE
    `;

    const allocations: FifoAllocation[] = [];
    let remainingToSell = new Decimal(quantityNeeded);
    let totalCost = new Decimal(0);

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

      allocations.push({
        purchaseDetailId: batch.id,
        productId,
        quantity: consumed,
        costPrice,
        purchasePrice: new Decimal(batch.purchase_price),
      });

      totalCost = totalCost.plus(costPrice.mul(consumed));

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
    await tx.$executeRaw`
      UPDATE purchase_details
      SET remaining = remaining + ${quantityToRestore.toNumber()}
      WHERE id = ${purchaseDetailId}::uuid
    `;
  }
}
