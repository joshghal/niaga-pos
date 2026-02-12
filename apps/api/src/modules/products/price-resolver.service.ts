import { Injectable } from '@nestjs/common';
import Decimal from 'decimal.js';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class PriceResolverService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * VB6: CekHarga() in FrmPenjualan.frm line 5827
   * Resolves the correct sell price for a product based on:
   * 1. Customer's priceType (level 1-5)
   * 2. Quantity breakpoints (minQuantity on ProductPrice)
   */
  async resolvePrice(
    tx: any,
    productId: string,
    customerPriceType: number,
    quantity: number,
  ): Promise<{ price: Decimal; priceLevel: number }> {
    const prices = await tx.productPrice.findMany({
      where: { productId },
      orderBy: { priceLevel: 'asc' },
    });

    if (prices.length === 0) {
      return { price: new Decimal(0), priceLevel: 1 };
    }

    // Determine base price from customer's price type
    const baseLevel = customerPriceType || 1;
    const basePrice = prices.find(
      (p: any) => p.priceLevel === baseLevel,
    );
    let resolvedPrice = basePrice
      ? new Decimal(basePrice.sellPrice)
      : new Decimal(prices[0].sellPrice);
    let resolvedLevel = basePrice ? baseLevel : prices[0].priceLevel;

    // Check quantity breakpoints (highest matching tier wins)
    // VB6: If Qty >= Jumlah_5 -> use Harga_5, elif Qty >= Jumlah_4 -> use Harga_4, etc.
    const qtyBreakpoints = prices
      .filter(
        (p: any) =>
          Number(p.minQuantity) > 0 && quantity >= Number(p.minQuantity),
      )
      .sort(
        (a: any, b: any) => Number(b.minQuantity) - Number(a.minQuantity),
      );

    if (qtyBreakpoints.length > 0) {
      const bestTier = qtyBreakpoints[0];
      resolvedPrice = new Decimal(bestTier.sellPrice);
      resolvedLevel = bestTier.priceLevel;
    }

    return { price: resolvedPrice, priceLevel: resolvedLevel };
  }

  /**
   * Auto-apply promotions: find the best active promotion for a product
   * (by product ID or category) and return adjusted price / free items.
   */
  async applyPromotions(
    tx: any,
    productId: string,
    categoryId: number | null,
    quantity: number,
    currentPrice: Decimal,
    saleDate: Date,
  ): Promise<{
    adjustedPrice: Decimal;
    promoApplied: boolean;
    promotionId: string | null;
    freeItems: Array<{ productId: string; quantity: number }>;
  }> {
    const orConditions: any[] = [{ productId }];
    if (categoryId) {
      orConditions.push({ categoryId });
    }

    const promos = await tx.promotion.findMany({
      where: {
        isActive: true,
        startDate: { lte: saleDate },
        endDate: { gte: saleDate },
        OR: orConditions,
      },
      orderBy: { createdAt: 'desc' },
    });

    if (promos.length === 0) {
      return {
        adjustedPrice: currentPrice,
        promoApplied: false,
        promotionId: null,
        freeItems: [],
      };
    }

    // Best match: product-level promo takes priority over category-level
    const promo =
      promos.find((p: any) => p.productId === productId) || promos[0];
    const freeItems: Array<{ productId: string; quantity: number }> = [];
    let adjustedPrice = currentPrice;

    switch (promo.promoType) {
      case 'percentage_discount': {
        const pct = new Decimal(promo.discountPct);
        adjustedPrice = currentPrice.mul(
          new Decimal(1).minus(pct.div(100)),
        );
        break;
      }
      case 'fixed_price': {
        adjustedPrice = new Decimal(promo.fixedPrice);
        break;
      }
      case 'buy_x_get_y': {
        if (quantity >= Number(promo.buyQty) && Number(promo.buyQty) > 0) {
          const sets = Math.floor(quantity / Number(promo.buyQty));
          const freeQuantity = sets * Number(promo.getQty);
          if (freeQuantity > 0) {
            freeItems.push({ productId, quantity: freeQuantity });
          }
        }
        break;
      }
    }

    return {
      adjustedPrice,
      promoApplied: true,
      promotionId: promo.id,
      freeItems,
    };
  }

  /**
   * VB6: QtyGrp() in FrmPenjualan.frm line 6125
   * For group pricing: accumulate qty across all items in same productGroup,
   * then re-resolve price for each item using total group qty.
   */
  async resolveGroupPricing(
    tx: any,
    items: Array<{
      productId: string;
      quantity: number;
      productGroup: string | null;
    }>,
    customerPriceType: number,
  ): Promise<Map<string, { price: Decimal; priceLevel: number }>> {
    // Group items by productGroup
    const groups = new Map<string, typeof items>();
    for (const item of items) {
      if (!item.productGroup) continue;
      const group = groups.get(item.productGroup) || [];
      group.push(item);
      groups.set(item.productGroup, group);
    }

    const results = new Map<
      string,
      { price: Decimal; priceLevel: number }
    >();

    for (const [, groupItems] of groups) {
      const totalGroupQty = groupItems.reduce(
        (sum, i) => sum + i.quantity,
        0,
      );

      for (const item of groupItems) {
        const resolved = await this.resolvePrice(
          tx,
          item.productId,
          customerPriceType,
          totalGroupQty,
        );
        results.set(item.productId, resolved);
      }
    }

    return results;
  }
}
