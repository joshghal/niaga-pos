import { create } from 'zustand';
import Decimal from 'decimal.js';
import { PaymentType } from '@kompres/shared';

export interface PosItem {
  productId: string;
  code: string;
  name: string;
  unit: string;
  sellPrice: number;
  costPrice: number;
  stockActual: number;
  qty: number;
  discount: number;
  taxPct: number;
  lineTotal: number;
}

interface AddItemInput {
  productId: string;
  code: string;
  name: string;
  unit: string;
  sellPrice: number;
  costPrice: number;
  stockActual: number;
  qty?: number;
  taxPct?: number;
}

function calcLineTotal(sellPrice: number, qty: number, discount: number): number {
  return new Decimal(sellPrice)
    .mul(qty)
    .mul(new Decimal(1).minus(new Decimal(discount).div(100)))
    .toDP(2)
    .toNumber();
}

interface PosState {
  items: PosItem[];
  paymentType: PaymentType;
  customerId: string | null;
  salesmanId: string | null;
  salesmanName: string;
  taxRate: number;
  downPayment: number;
  saleDate: string;
  dueDate: string;
  notes: string;
  cardNumber: string;
  bankName: string;
  koreksiSaleId: string | null;

  addItem: (input: AddItemInput) => void;
  removeItem: (index: number) => void;
  updateItemQty: (index: number, qty: number) => void;
  updateItemDiscount: (index: number, discount: number) => void;
  setPaymentType: (type: PaymentType) => void;
  setCustomerId: (id: string | null) => void;
  setSalesmanId: (id: string | null) => void;
  setSalesmanName: (name: string) => void;
  setTaxRate: (rate: number) => void;
  setDownPayment: (dp: number) => void;
  setSaleDate: (date: string) => void;
  setDueDate: (date: string) => void;
  setNotes: (notes: string) => void;
  setCardNumber: (num: string) => void;
  setBankName: (name: string) => void;
  setKoreksiSaleId: (id: string | null) => void;
  getSubtotal: () => number;
  getTaxTotal: () => number;
  getGrandTotal: () => number;
  clear: () => void;
}

const initialState = {
  items: [] as PosItem[],
  paymentType: PaymentType.TUNAI,
  customerId: null as string | null,
  salesmanId: null as string | null,
  salesmanName: '',
  taxRate: 0,
  downPayment: 0,
  saleDate: new Date().toISOString().slice(0, 10),
  dueDate: '',
  notes: '',
  cardNumber: '',
  bankName: '',
  koreksiSaleId: null as string | null,
};

export const usePosStore = create<PosState>((set, get) => ({
  ...initialState,

  addItem: (input) => {
    const qty = input.qty ?? 1;
    set((state) => {
      const existingIdx = state.items.findIndex((i) => i.productId === input.productId);
      if (existingIdx >= 0) {
        const updated = [...state.items];
        const existing = updated[existingIdx];
        const newQty = existing.qty + qty;
        updated[existingIdx] = {
          ...existing,
          qty: newQty,
          lineTotal: calcLineTotal(existing.sellPrice, newQty, existing.discount),
        };
        return { items: updated };
      }
      return {
        items: [
          ...state.items,
          {
            productId: input.productId,
            code: input.code,
            name: input.name,
            unit: input.unit,
            sellPrice: input.sellPrice,
            costPrice: input.costPrice,
            stockActual: input.stockActual,
            qty,
            discount: 0,
            taxPct: input.taxPct ?? 0,
            lineTotal: calcLineTotal(input.sellPrice, qty, 0),
          },
        ],
      };
    });
  },

  removeItem: (index) => {
    set((state) => {
      if (index < 0 || index >= state.items.length) return state;
      return { items: state.items.filter((_, i) => i !== index) };
    });
  },

  updateItemQty: (index, qty) => {
    if (qty <= 0) return;
    set((state) => {
      const updated = [...state.items];
      if (!updated[index]) return state;
      updated[index] = {
        ...updated[index],
        qty,
        lineTotal: calcLineTotal(updated[index].sellPrice, qty, updated[index].discount),
      };
      return { items: updated };
    });
  },

  updateItemDiscount: (index, discount) => {
    const clamped = Math.min(100, Math.max(0, discount));
    set((state) => {
      const updated = [...state.items];
      if (!updated[index]) return state;
      updated[index] = {
        ...updated[index],
        discount: clamped,
        lineTotal: calcLineTotal(updated[index].sellPrice, updated[index].qty, clamped),
      };
      return { items: updated };
    });
  },

  setPaymentType: (type) => set({ paymentType: type }),
  setCustomerId: (id) => set({ customerId: id }),
  setSalesmanId: (id) => set({ salesmanId: id }),
  setSalesmanName: (name) => set({ salesmanName: name }),
  setTaxRate: (rate) => set({ taxRate: rate }),
  setDownPayment: (dp) => set({ downPayment: dp }),
  setSaleDate: (date) => set({ saleDate: date }),
  setDueDate: (date) => set({ dueDate: date }),
  setNotes: (notes) => set({ notes }),
  setCardNumber: (num) => set({ cardNumber: num }),
  setBankName: (name) => set({ bankName: name }),
  setKoreksiSaleId: (id) => set({ koreksiSaleId: id }),

  getSubtotal: () => {
    const { items } = get();
    return items.reduce(
      (sum, item) => new Decimal(sum).plus(item.lineTotal).toNumber(),
      0
    );
  },

  getTaxTotal: () => {
    const subtotal = get().getSubtotal();
    const { taxRate } = get();
    return new Decimal(subtotal).mul(taxRate).div(100).toDP(0).toNumber();
  },

  getGrandTotal: () => {
    return new Decimal(get().getSubtotal()).plus(get().getTaxTotal()).toNumber();
  },

  clear: () => set({ ...initialState, saleDate: new Date().toISOString().slice(0, 10) }),
}));
