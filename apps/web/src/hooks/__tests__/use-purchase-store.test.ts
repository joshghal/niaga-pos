import { usePurchaseStore } from '../use-purchase-store';
import { PurchaseType } from '@kompres/shared';
import Decimal from 'decimal.js';

describe('usePurchaseStore', () => {
  beforeEach(() => {
    usePurchaseStore.getState().clear();
  });

  describe('addItem', () => {
    it('adds item with purchasePrice, qty, 4 discount tiers', () => {
      usePurchaseStore.getState().addItem({
        productId: 'p1',
        code: 'BRG001',
        name: 'Produk A',
        unit: 'PCS',
        purchasePrice: 10000,
      });

      const items = usePurchaseStore.getState().items;
      expect(items).toHaveLength(1);
      expect(items[0].productId).toBe('p1');
      expect(items[0].purchasePrice).toBe(10000);
      expect(items[0].disc1).toBe(0);
      expect(items[0].disc2).toBe(0);
      expect(items[0].disc3).toBe(0);
      expect(items[0].disc4).toBe(0);
    });

    it('calculates lineTotal with 4-tier compound discount', () => {
      usePurchaseStore.getState().addItem({
        productId: 'p1',
        code: 'BRG001',
        name: 'Produk A',
        unit: 'PCS',
        purchasePrice: 10000,
        qty: 1,
        disc1: 10,
        disc2: 5,
        disc3: 2,
        disc4: 1,
      });

      const items = usePurchaseStore.getState().items;
      // 10000 * 0.9 * 0.95 * 0.98 * 0.99 = 8295.21
      expect(items[0].lineTotal).toBeCloseTo(8295.21, 2);
    });

    it('addItem stores taxPct from product', () => {
      usePurchaseStore.getState().addItem({
        productId: 'p1',
        code: 'BRG001',
        name: 'Produk A',
        unit: 'PCS',
        purchasePrice: 10000,
        taxPct: 11,
      });

      const items = usePurchaseStore.getState().items;
      expect(items[0].taxPct).toBe(11);
    });

    it('defaults taxPct to 0 when not provided', () => {
      usePurchaseStore.getState().addItem({
        productId: 'p1',
        code: 'BRG001',
        name: 'Produk A',
        unit: 'PCS',
        purchasePrice: 10000,
      });

      const items = usePurchaseStore.getState().items;
      expect(items[0].taxPct).toBe(0);
    });

    it('4-tier: 10000 * (1-d1/100) * (1-d2/100) * (1-d3/100) * (1-d4/100)', () => {
      usePurchaseStore.getState().addItem({
        productId: 'p1',
        code: 'BRG001',
        name: 'Produk A',
        unit: 'PCS',
        purchasePrice: 10000,
        qty: 2,
        disc1: 10,
        disc2: 5,
        disc3: 0,
        disc4: 0,
      });

      const items = usePurchaseStore.getState().items;
      // 10000 * 2 * 0.9 * 0.95 = 17100
      expect(items[0].lineTotal).toBeCloseTo(17100, 2);
    });
  });

  describe('financial calculations', () => {
    it('getSubtotal() sums all lineTotals', () => {
      usePurchaseStore.getState().addItem({
        productId: 'p1', code: 'A', name: 'A', unit: 'PCS', purchasePrice: 5000,
      });
      usePurchaseStore.getState().addItem({
        productId: 'p2', code: 'B', name: 'B', unit: 'PCS', purchasePrice: 3000, qty: 2,
      });

      // 5000 + 6000 = 11000
      expect(usePurchaseStore.getState().getSubtotal()).toBe(11000);
    });

    it('getTaxTotal() from tax percentage', () => {
      usePurchaseStore.getState().addItem({
        productId: 'p1', code: 'A', name: 'A', unit: 'PCS', purchasePrice: 10000,
      });
      usePurchaseStore.getState().setTaxRate(11);

      // 10000 * 11 / 100 = 1100
      expect(usePurchaseStore.getState().getTaxTotal()).toBe(1100);
    });

    it('getGrandTotal() = subtotal + tax', () => {
      usePurchaseStore.getState().addItem({
        productId: 'p1', code: 'A', name: 'A', unit: 'PCS', purchasePrice: 10000,
      });
      usePurchaseStore.getState().setTaxRate(11);

      expect(usePurchaseStore.getState().getGrandTotal()).toBe(11100);
    });

    it('handles zero items', () => {
      expect(usePurchaseStore.getState().getSubtotal()).toBe(0);
      expect(usePurchaseStore.getState().getTaxTotal()).toBe(0);
      expect(usePurchaseStore.getState().getGrandTotal()).toBe(0);
    });
  });

  describe('state management', () => {
    it('sets supplierId', () => {
      usePurchaseStore.getState().setSupplierId('s1');
      expect(usePurchaseStore.getState().supplierId).toBe('s1');
    });

    it('defaults purchaseType to PurchaseType.TUNAI', () => {
      expect(usePurchaseStore.getState().purchaseType).toBe(PurchaseType.TUNAI);
    });

    it('sets purchaseType tunai/kredit', () => {
      usePurchaseStore.getState().setPurchaseType(PurchaseType.KREDIT);
      expect(usePurchaseStore.getState().purchaseType).toBe(PurchaseType.KREDIT);
    });

    it('clear() resets all state', () => {
      usePurchaseStore.getState().addItem({
        productId: 'p1', code: 'A', name: 'A', unit: 'PCS', purchasePrice: 10000,
      });
      usePurchaseStore.getState().setSupplierId('s1');
      usePurchaseStore.getState().clear();

      expect(usePurchaseStore.getState().items).toHaveLength(0);
      expect(usePurchaseStore.getState().supplierId).toBeNull();
    });

    it('removeItem removes by index', () => {
      usePurchaseStore.getState().addItem({
        productId: 'p1', code: 'A', name: 'A', unit: 'PCS', purchasePrice: 5000,
      });
      usePurchaseStore.getState().addItem({
        productId: 'p2', code: 'B', name: 'B', unit: 'PCS', purchasePrice: 3000,
      });

      usePurchaseStore.getState().removeItem(0);
      expect(usePurchaseStore.getState().items).toHaveLength(1);
      expect(usePurchaseStore.getState().items[0].productId).toBe('p2');
    });

    it('updateItemQty recalculates', () => {
      usePurchaseStore.getState().addItem({
        productId: 'p1', code: 'A', name: 'A', unit: 'PCS', purchasePrice: 5000,
      });

      usePurchaseStore.getState().updateItemQty(0, 3);
      expect(usePurchaseStore.getState().items[0].qty).toBe(3);
      expect(usePurchaseStore.getState().items[0].lineTotal).toBe(15000);
    });

    it('setTaxRate updates tax rate', () => {
      usePurchaseStore.getState().setTaxRate(11);
      expect(usePurchaseStore.getState().taxRate).toBe(11);
    });

    it('setDownPayment updates DP', () => {
      usePurchaseStore.getState().setDownPayment(50000);
      expect(usePurchaseStore.getState().downPayment).toBe(50000);
    });
  });
});
