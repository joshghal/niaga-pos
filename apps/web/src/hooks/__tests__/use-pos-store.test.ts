import Decimal from 'decimal.js';
import { PaymentType } from '@kompres/shared';
import { usePosStore } from '../use-pos-store';

const sampleProduct = {
  productId: 'p1',
  code: 'BRG001',
  name: 'Indomie Goreng',
  unit: 'DUS',
  sellPrice: 95000,
  costPrice: 85000,
  stockActual: 100,
};

describe('usePosStore', () => {
  beforeEach(() => {
    usePosStore.getState().clear();
  });

  describe('addItem', () => {
    it('adds a new product to items array', () => {
      usePosStore.getState().addItem(sampleProduct);
      expect(usePosStore.getState().items).toHaveLength(1);
      expect(usePosStore.getState().items[0].code).toBe('BRG001');
    });

    it('sets default qty to 1', () => {
      usePosStore.getState().addItem(sampleProduct);
      expect(usePosStore.getState().items[0].qty).toBe(1);
    });

    it('calculates lineTotal = sellPrice * qty', () => {
      usePosStore.getState().addItem(sampleProduct);
      expect(usePosStore.getState().items[0].lineTotal).toBe(95000);
    });

    it('merges duplicate productId by incrementing qty', () => {
      usePosStore.getState().addItem(sampleProduct);
      usePosStore.getState().addItem(sampleProduct);
      expect(usePosStore.getState().items).toHaveLength(1);
      expect(usePosStore.getState().items[0].qty).toBe(2);
    });

    it('recalculates lineTotal after qty merge', () => {
      usePosStore.getState().addItem(sampleProduct);
      usePosStore.getState().addItem(sampleProduct);
      expect(usePosStore.getState().items[0].lineTotal).toBe(190000);
    });

    it('accepts custom qty', () => {
      usePosStore.getState().addItem({ ...sampleProduct, qty: 3 });
      expect(usePosStore.getState().items[0].qty).toBe(3);
      expect(usePosStore.getState().items[0].lineTotal).toBe(285000);
    });
  });

  describe('removeItem', () => {
    it('removes item at given index', () => {
      usePosStore.getState().addItem(sampleProduct);
      usePosStore.getState().addItem({ ...sampleProduct, productId: 'p2', code: 'BRG002' });
      usePosStore.getState().removeItem(0);
      expect(usePosStore.getState().items).toHaveLength(1);
      expect(usePosStore.getState().items[0].code).toBe('BRG002');
    });

    it('does nothing for out-of-range index', () => {
      usePosStore.getState().addItem(sampleProduct);
      usePosStore.getState().removeItem(5);
      expect(usePosStore.getState().items).toHaveLength(1);
    });
  });

  describe('updateItemQty', () => {
    it('updates quantity for item at index', () => {
      usePosStore.getState().addItem(sampleProduct);
      usePosStore.getState().updateItemQty(0, 5);
      expect(usePosStore.getState().items[0].qty).toBe(5);
    });

    it('recalculates lineTotal after qty change', () => {
      usePosStore.getState().addItem(sampleProduct);
      usePosStore.getState().updateItemQty(0, 5);
      expect(usePosStore.getState().items[0].lineTotal).toBe(475000);
    });

    it('rejects qty <= 0', () => {
      usePosStore.getState().addItem(sampleProduct);
      usePosStore.getState().updateItemQty(0, 0);
      expect(usePosStore.getState().items[0].qty).toBe(1); // unchanged
    });
  });

  describe('updateItemDiscount', () => {
    it('applies percentage discount to lineTotal', () => {
      usePosStore.getState().addItem({ ...sampleProduct, sellPrice: 10000 });
      usePosStore.getState().updateItemDiscount(0, 10);
      expect(usePosStore.getState().items[0].discount).toBe(10);
      expect(usePosStore.getState().items[0].lineTotal).toBe(9000);
    });

    it('discount 10% on 10000 = lineTotal 9000', () => {
      usePosStore.getState().addItem({ ...sampleProduct, sellPrice: 10000 });
      usePosStore.getState().updateItemDiscount(0, 10);
      expect(usePosStore.getState().items[0].lineTotal).toBe(9000);
    });
  });

  describe('financial calculations (decimal.js)', () => {
    it('getSubtotal() sums all lineTotals', () => {
      usePosStore.getState().addItem({ ...sampleProduct, sellPrice: 10000 });
      usePosStore.getState().addItem({ ...sampleProduct, productId: 'p2', code: 'BRG002', sellPrice: 20000 });
      expect(usePosStore.getState().getSubtotal()).toBe(30000);
    });

    it('getTaxTotal() = subtotal * taxRate / 100', () => {
      usePosStore.getState().addItem({ ...sampleProduct, sellPrice: 100000 });
      usePosStore.getState().setTaxRate(11);
      expect(usePosStore.getState().getTaxTotal()).toBe(11000);
    });

    it('getGrandTotal() = subtotal + taxTotal', () => {
      usePosStore.getState().addItem({ ...sampleProduct, sellPrice: 100000 });
      usePosStore.getState().setTaxRate(11);
      expect(usePosStore.getState().getGrandTotal()).toBe(111000);
    });

    it('handles 4-tier discount: 10000 * 0.9 * 0.95 * 0.98 * 0.99 = 8295.21', () => {
      const result = new Decimal(10000)
        .mul(new Decimal(1).minus(new Decimal(10).div(100)))
        .mul(new Decimal(1).minus(new Decimal(5).div(100)))
        .mul(new Decimal(1).minus(new Decimal(2).div(100)))
        .mul(new Decimal(1).minus(new Decimal(1).div(100)))
        .toNumber();
      expect(result).toBe(8295.21);
    });

    it('never produces floating point errors (0.1 + 0.2 = 0.3)', () => {
      const result = new Decimal(0.1).plus(new Decimal(0.2)).toNumber();
      expect(result).toBe(0.3);
    });

    it('handles zero items → totals are 0', () => {
      expect(usePosStore.getState().getSubtotal()).toBe(0);
      expect(usePosStore.getState().getTaxTotal()).toBe(0);
      expect(usePosStore.getState().getGrandTotal()).toBe(0);
    });
  });

  describe('payment type', () => {
    it('defaults to tunai', () => {
      expect(usePosStore.getState().paymentType).toBe(PaymentType.TUNAI);
    });

    it('setPaymentType changes payment type', () => {
      usePosStore.getState().setPaymentType(PaymentType.KREDIT);
      expect(usePosStore.getState().paymentType).toBe(PaymentType.KREDIT);
    });
  });

  describe('clear', () => {
    it('resets all state to defaults', () => {
      usePosStore.getState().addItem(sampleProduct);
      usePosStore.getState().setPaymentType(PaymentType.KREDIT);
      usePosStore.getState().clear();

      expect(usePosStore.getState().paymentType).toBe(PaymentType.TUNAI);
    });

    it('clears items array', () => {
      usePosStore.getState().addItem(sampleProduct);
      usePosStore.getState().clear();
      expect(usePosStore.getState().items).toHaveLength(0);
    });
  });

  describe('discount validation', () => {
    it('clamps discount to max 100', () => {
      const store = usePosStore.getState();
      store.addItem({
        productId: 'p1', code: 'A', name: 'Test', unit: 'pcs',
        sellPrice: 10000, costPrice: 5000, stockActual: 10,
      });
      store.updateItemDiscount(0, 150);
      expect(usePosStore.getState().items[0].discount).toBe(100);
      expect(usePosStore.getState().items[0].lineTotal).toBe(0);
    });

    it('clamps discount to min 0', () => {
      const store = usePosStore.getState();
      store.addItem({
        productId: 'p2', code: 'B', name: 'Test2', unit: 'pcs',
        sellPrice: 10000, costPrice: 5000, stockActual: 10,
      });
      store.updateItemDiscount(0, -10);
      expect(usePosStore.getState().items[0].discount).toBe(0);
    });
  });

  describe('taxPct per item', () => {
    it('addItem stores taxPct from product', () => {
      usePosStore.getState().addItem({ ...sampleProduct, taxPct: 11 });
      expect(usePosStore.getState().items[0].taxPct).toBe(11);
    });

    it('defaults taxPct to 0 when not provided', () => {
      usePosStore.getState().addItem(sampleProduct);
      expect(usePosStore.getState().items[0].taxPct).toBe(0);
    });
  });

  describe('headerDiscount', () => {
    it('should apply header discount to grand total', () => {
      usePosStore.getState().addItem({
        productId: 'p1', code: 'P1', name: 'Product 1',
        unit: 'pcs', sellPrice: 10000, costPrice: 5000, stockActual: 100,
      });
      usePosStore.getState().setHeaderDiscount(10);
      // subtotal = 10000, discount 10% = 9000, no tax
      expect(usePosStore.getState().getGrandTotal()).toBe(9000);
    });

    it('should apply header discount before tax', () => {
      usePosStore.getState().addItem({
        productId: 'p1', code: 'P1', name: 'Product 1',
        unit: 'pcs', sellPrice: 100000, costPrice: 50000, stockActual: 100,
      });
      usePosStore.getState().setTaxRate(10);
      usePosStore.getState().setHeaderDiscount(20);
      // subtotal = 100000, discount 20% = 80000, tax 10% of 80000 = 8000
      expect(usePosStore.getState().getTaxTotal()).toBe(8000);
      expect(usePosStore.getState().getGrandTotal()).toBe(88000);
    });

    it('should clamp header discount to 0-100', () => {
      usePosStore.getState().setHeaderDiscount(150);
      expect(usePosStore.getState().headerDiscount).toBe(100);
      usePosStore.getState().setHeaderDiscount(-10);
      expect(usePosStore.getState().headerDiscount).toBe(0);
    });

    it('should reset header discount on clear', () => {
      usePosStore.getState().setHeaderDiscount(15);
      usePosStore.getState().clear();
      expect(usePosStore.getState().headerDiscount).toBe(0);
    });
  });

  describe('koreksi sale tracking', () => {
    it('stores and clears koreksiSaleId', () => {
      const store = usePosStore.getState();
      store.setKoreksiSaleId('sale-123');
      expect(usePosStore.getState().koreksiSaleId).toBe('sale-123');
      store.clear();
      expect(usePosStore.getState().koreksiSaleId).toBeNull();
    });
  });
});
