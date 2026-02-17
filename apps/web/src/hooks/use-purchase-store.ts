import { create } from 'zustand';
import Decimal from 'decimal.js';
import { PurchaseType } from '@kompres/shared';
import { getServerToday } from '@/lib/server-time';

export interface PurchaseItem {
  productId: string;
  code: string;
  name: string;
  unit: string;
  purchasePrice: number;
  sellPrice: number;
  qty: number;
  disc1: number;
  disc2: number;
  disc3: number;
  disc4: number;
  taxPct: number;
  lineTotal: number;
  lastPurchasePrice: number;
  margin: number;
  sellPrice2: number;
  sellPrice3: number;
  sellPrice4: number;
  sellPrice5: number;
}

export interface AddPurchaseItemInput {
  productId: string;
  code: string;
  name: string;
  unit: string;
  purchasePrice: number;
  sellPrice?: number;
  qty?: number;
  disc1?: number;
  disc2?: number;
  disc3?: number;
  disc4?: number;
  taxPct?: number;
  lastPurchasePrice?: number;
  margin?: number;
  sellPrice2?: number;
  sellPrice3?: number;
  sellPrice4?: number;
  sellPrice5?: number;
}

interface PurchaseState {
  items: PurchaseItem[];
  supplierId: string | null;
  purchaseType: PurchaseType;
  taxRate: number;
  downPayment: number;
  purchaseDate: string;
  invoiceNumber: string;
  dueDate: string;
  notes: string;
  koreksiId: string | null;
  showSellPrices: boolean;

  addItem: (input: AddPurchaseItemInput) => void;
  removeItem: (index: number) => void;
  updateItemQty: (index: number, qty: number) => void;
  updateItemDiscount: (index: number, tier: 1 | 2 | 3 | 4, value: number) => void;
  updateItemPrice: (index: number, purchasePrice: number) => void;
  updateItemSellPrice: (index: number, sellPrice: number) => void;
  updateItemTaxPct: (index: number, taxPct: number) => void;
  updateItemField: (index: number, field: keyof PurchaseItem, value: number | string) => void;
  setSupplierId: (id: string | null) => void;
  setPurchaseType: (type: PurchaseType) => void;
  setTaxRate: (rate: number) => void;
  setDownPayment: (dp: number) => void;
  setPurchaseDate: (date: string) => void;
  setInvoiceNumber: (num: string) => void;
  setDueDate: (date: string) => void;
  setNotes: (notes: string) => void;
  setKoreksiId: (id: string | null) => void;
  setShowSellPrices: (show: boolean) => void;
  loadFromPurchase: (purchase: any) => void;
  getSubtotal: () => number;
  getTaxTotal: () => number;
  getGrandTotal: () => number;
  clear: () => void;
}

function calcLineTotal(
  purchasePrice: number,
  qty: number,
  disc1: number,
  disc2: number,
  disc3: number,
  disc4: number,
  taxPct: number,
): number {
  return new Decimal(purchasePrice)
    .mul(qty)
    .mul(new Decimal(100).minus(disc1).div(100))
    .mul(new Decimal(100).minus(disc2).div(100))
    .mul(new Decimal(100).minus(disc3).div(100))
    .mul(new Decimal(100).minus(disc4).div(100))
    .mul(new Decimal(100).plus(taxPct).div(100))
    .toDecimalPlaces(2)
    .toNumber();
}

const initialState = {
  items: [] as PurchaseItem[],
  supplierId: null as string | null,
  purchaseType: PurchaseType.TUNAI,
  taxRate: 0,
  downPayment: 0,
  purchaseDate: getServerToday(),
  invoiceNumber: '',
  dueDate: '',
  notes: '',
  koreksiId: null as string | null,
  showSellPrices: false,
};

function recalcItem(item: PurchaseItem): PurchaseItem {
  return {
    ...item,
    lineTotal: calcLineTotal(item.purchasePrice, item.qty, item.disc1, item.disc2, item.disc3, item.disc4, item.taxPct),
  };
}

export const usePurchaseStore = create<PurchaseState>((set, get) => ({
  ...initialState,

  addItem: (input) => {
    const qty = input.qty ?? 1;
    const disc1 = input.disc1 ?? 0;
    const disc2 = input.disc2 ?? 0;
    const disc3 = input.disc3 ?? 0;
    const disc4 = input.disc4 ?? 0;
    const taxPct = input.taxPct ?? 0;
    const lineTotal = calcLineTotal(input.purchasePrice, qty, disc1, disc2, disc3, disc4, taxPct);

    set((state) => ({
      items: [...state.items, {
        productId: input.productId,
        code: input.code,
        name: input.name,
        unit: input.unit,
        purchasePrice: input.purchasePrice,
        sellPrice: input.sellPrice ?? 0,
        qty,
        disc1,
        disc2,
        disc3,
        disc4,
        taxPct,
        lineTotal,
        lastPurchasePrice: input.lastPurchasePrice ?? 0,
        margin: input.margin ?? 0,
        sellPrice2: input.sellPrice2 ?? 0,
        sellPrice3: input.sellPrice3 ?? 0,
        sellPrice4: input.sellPrice4 ?? 0,
        sellPrice5: input.sellPrice5 ?? 0,
      }],
    }));
  },

  removeItem: (index) => {
    set((state) => ({
      items: state.items.filter((_, i) => i !== index),
    }));
  },

  updateItemQty: (index, qty) => {
    if (qty <= 0) return;
    set((state) => {
      const updated = [...state.items];
      if (index >= 0 && index < updated.length) {
        updated[index] = recalcItem({ ...updated[index], qty });
      }
      return { items: updated };
    });
  },

  updateItemDiscount: (index, tier, value) => {
    set((state) => {
      const updated = [...state.items];
      if (index >= 0 && index < updated.length) {
        const item = { ...updated[index] };
        if (tier === 1) item.disc1 = value;
        else if (tier === 2) item.disc2 = value;
        else if (tier === 3) item.disc3 = value;
        else if (tier === 4) item.disc4 = value;
        updated[index] = recalcItem(item);
      }
      return { items: updated };
    });
  },

  updateItemPrice: (index, purchasePrice) => {
    set((state) => {
      const updated = [...state.items];
      if (index >= 0 && index < updated.length) {
        updated[index] = recalcItem({ ...updated[index], purchasePrice });
      }
      return { items: updated };
    });
  },

  updateItemSellPrice: (index, sellPrice) => {
    set((state) => {
      const updated = [...state.items];
      if (index >= 0 && index < updated.length) {
        updated[index] = { ...updated[index], sellPrice };
      }
      return { items: updated };
    });
  },

  updateItemTaxPct: (index, taxPct) => {
    set((state) => {
      const updated = [...state.items];
      if (index >= 0 && index < updated.length) {
        updated[index] = recalcItem({ ...updated[index], taxPct });
      }
      return { items: updated };
    });
  },

  updateItemField: (index, field, value) => {
    set((state) => {
      const updated = [...state.items];
      if (index >= 0 && index < updated.length) {
        const item = { ...updated[index], [field]: value };
        // Recalc if it's a numeric field that affects lineTotal
        if (['purchasePrice', 'qty', 'disc1', 'disc2', 'disc3', 'disc4', 'taxPct'].includes(field)) {
          updated[index] = recalcItem(item);
        } else {
          updated[index] = item;
        }
      }
      return { items: updated };
    });
  },

  setSupplierId: (id) => set({ supplierId: id }),
  setPurchaseType: (type) => set({ purchaseType: type }),
  setTaxRate: (rate) => set({ taxRate: rate }),
  setDownPayment: (dp) => set({ downPayment: dp }),
  setPurchaseDate: (date) => set({ purchaseDate: date }),
  setInvoiceNumber: (num) => set({ invoiceNumber: num }),
  setDueDate: (date) => set({ dueDate: date }),
  setNotes: (notes) => set({ notes: notes.slice(0, 100) }),
  setKoreksiId: (id) => set({ koreksiId: id }),
  setShowSellPrices: (show) => set({ showSellPrices: show }),

  loadFromPurchase: (purchase: any) => {
    const details = purchase.details ?? purchase.purchaseDetails ?? [];
    const items: PurchaseItem[] = details.map((d: any) => {
      const pp = Number(d.purchasePrice ?? d.price ?? 0);
      const qty = Number(d.quantity ?? d.qty ?? 1);
      const d1 = Number(d.discount1 ?? d.disc1 ?? 0);
      const d2 = Number(d.discount2 ?? d.disc2 ?? 0);
      const d3 = Number(d.discount3 ?? d.disc3 ?? 0);
      const d4 = Number(d.discount4 ?? d.disc4 ?? 0);
      const tax = Number(d.taxPct ?? 0);
      const product = d.product ?? {};
      return {
        productId: d.productId ?? product.id ?? '',
        code: product.code ?? d.code ?? '',
        name: product.name ?? d.name ?? '',
        unit: product.unit ?? d.unit ?? '',
        purchasePrice: pp,
        sellPrice: Number(d.sellPrice ?? product.sellPrice1 ?? 0),
        qty,
        disc1: d1,
        disc2: d2,
        disc3: d3,
        disc4: d4,
        taxPct: tax,
        lineTotal: calcLineTotal(pp, qty, d1, d2, d3, d4, tax),
        lastPurchasePrice: Number(product.costPrice ?? 0),
        margin: 0,
        sellPrice2: Number(product.sellPrice2 ?? 0),
        sellPrice3: Number(product.sellPrice3 ?? 0),
        sellPrice4: Number(product.sellPrice4 ?? 0),
        sellPrice5: 0,
      };
    });

    set({
      koreksiId: purchase.id,
      supplierId: purchase.supplierId,
      purchaseType: purchase.purchaseType,
      invoiceNumber: purchase.invoiceNumber ?? '',
      purchaseDate: purchase.purchaseDate ? String(purchase.purchaseDate).slice(0, 10) : getServerToday(),
      dueDate: purchase.dueDate ? String(purchase.dueDate).slice(0, 10) : '',
      downPayment: Number(purchase.downPayment ?? 0),
      taxRate: Number(purchase.taxRate ?? 0),
      notes: purchase.notes ?? '',
      items,
    });
  },

  getSubtotal: () => {
    const { items } = get();
    return items.reduce((sum, item) => new Decimal(sum).plus(item.lineTotal).toNumber(), 0);
  },

  getTaxTotal: () => {
    const subtotal = get().getSubtotal();
    const { taxRate } = get();
    return new Decimal(subtotal).mul(taxRate).div(100).toDecimalPlaces(2).toNumber();
  },

  getGrandTotal: () => {
    return new Decimal(get().getSubtotal()).plus(get().getTaxTotal()).toNumber();
  },

  clear: () => set({
    ...initialState,
    purchaseDate: getServerToday(),
    invoiceNumber: '',
    dueDate: '',
    koreksiId: null,
    showSellPrices: false,
  }),
}));
