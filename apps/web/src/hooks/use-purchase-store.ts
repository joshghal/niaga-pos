import { create } from 'zustand';
import Decimal from 'decimal.js';
import { PurchaseType } from '@kompres/shared';

interface PurchaseItem {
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
}

interface AddPurchaseItemInput {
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

  addItem: (input: AddPurchaseItemInput) => void;
  removeItem: (index: number) => void;
  updateItemQty: (index: number, qty: number) => void;
  updateItemDiscount: (index: number, tier: 1 | 2 | 3 | 4, value: number) => void;
  setSupplierId: (id: string | null) => void;
  setPurchaseType: (type: PurchaseType) => void;
  setTaxRate: (rate: number) => void;
  setDownPayment: (dp: number) => void;
  setPurchaseDate: (date: string) => void;
  setInvoiceNumber: (num: string) => void;
  setDueDate: (date: string) => void;
  setNotes: (notes: string) => void;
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
): number {
  return new Decimal(purchasePrice)
    .mul(qty)
    .mul(new Decimal(100).minus(disc1).div(100))
    .mul(new Decimal(100).minus(disc2).div(100))
    .mul(new Decimal(100).minus(disc3).div(100))
    .mul(new Decimal(100).minus(disc4).div(100))
    .toDecimalPlaces(2)
    .toNumber();
}

const initialState = {
  items: [] as PurchaseItem[],
  supplierId: null as string | null,
  purchaseType: PurchaseType.TUNAI,
  taxRate: 0,
  downPayment: 0,
  purchaseDate: new Date().toISOString().slice(0, 10),
  invoiceNumber: '',
  dueDate: '',
  notes: '',
};

export const usePurchaseStore = create<PurchaseState>((set, get) => ({
  ...initialState,

  addItem: (input) => {
    const qty = input.qty ?? 1;
    const disc1 = input.disc1 ?? 0;
    const disc2 = input.disc2 ?? 0;
    const disc3 = input.disc3 ?? 0;
    const disc4 = input.disc4 ?? 0;
    const lineTotal = calcLineTotal(input.purchasePrice, qty, disc1, disc2, disc3, disc4);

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
        taxPct: input.taxPct ?? 0,
        lineTotal,
        lastPurchasePrice: input.lastPurchasePrice ?? 0,
        margin: input.margin ?? 0,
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
        const item = { ...updated[index], qty };
        item.lineTotal = calcLineTotal(item.purchasePrice, qty, item.disc1, item.disc2, item.disc3, item.disc4);
        updated[index] = item;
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
        item.lineTotal = calcLineTotal(item.purchasePrice, item.qty, item.disc1, item.disc2, item.disc3, item.disc4);
        updated[index] = item;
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

  clear: () => set({ ...initialState, purchaseDate: new Date().toISOString().slice(0, 10), invoiceNumber: '', dueDate: '' }),
}));
