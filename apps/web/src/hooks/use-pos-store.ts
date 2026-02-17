import { create } from 'zustand';
import Decimal from 'decimal.js';
import { PaymentType } from '@kompres/shared';
import { toast } from 'sonner';
import { getServerToday } from '@/lib/server-time';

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
  minSellQty?: number;
  packInfo?: string;
  isPriceLocked?: boolean;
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
  minSellQty?: number;
  packInfo?: string;
  isPriceLocked?: boolean;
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
  giroNumber: string;
  giroDueDate: string;
  headerDiscount: number;
  costPriceMode: boolean;
  pointsRedeemed: number;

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
  setGiroNumber: (num: string) => void;
  setGiroDueDate: (date: string) => void;
  setHeaderDiscount: (pct: number) => void;
  setCostPriceMode: (mode: boolean) => void;
  setPointsRedeemed: (n: number) => void;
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
  saleDate: getServerToday(),
  dueDate: '',
  notes: '',
  cardNumber: '',
  bankName: '',
  koreksiSaleId: null as string | null,
  giroNumber: '',
  giroDueDate: '',
  headerDiscount: 0,
  costPriceMode: false,
  pointsRedeemed: 0,
};

export const usePosStore = create<PosState>((set, get) => ({
  ...initialState,

  addItem: (input) => {
    let qty = input.qty ?? 1;
    if (input.minSellQty && qty < input.minSellQty) {
      toast.info(`Qty minimum jual ${input.name}: ${input.minSellQty}, disesuaikan`);
      qty = input.minSellQty;
    }
    set((state) => {
      const price = state.costPriceMode ? input.costPrice : input.sellPrice;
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
            sellPrice: price,
            costPrice: input.costPrice,
            stockActual: input.stockActual,
            qty,
            discount: 0,
            taxPct: input.taxPct ?? 0,
            lineTotal: calcLineTotal(price, qty, 0),
            minSellQty: input.minSellQty,
            packInfo: input.packInfo,
            isPriceLocked: input.isPriceLocked,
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
  setNotes: (notes) => set({ notes: notes.slice(0, 100) }),
  setCardNumber: (num) => set({ cardNumber: num }),
  setBankName: (name) => set({ bankName: name }),
  setKoreksiSaleId: (id) => set({ koreksiSaleId: id }),
  setGiroNumber: (num) => set({ giroNumber: num }),
  setGiroDueDate: (date) => set({ giroDueDate: date }),
  setHeaderDiscount: (pct) => set({ headerDiscount: Math.min(100, Math.max(0, pct)) }),
  setCostPriceMode: (mode) => set({ costPriceMode: mode }),
  setPointsRedeemed: (n) => set({ pointsRedeemed: Math.max(0, n) }),

  getSubtotal: () => {
    const { items } = get();
    return items.reduce(
      (sum, item) => new Decimal(sum).plus(item.lineTotal).toNumber(),
      0
    );
  },

  getTaxTotal: () => {
    const subtotal = get().getSubtotal();
    const { taxRate, headerDiscount } = get();
    const discountedSubtotal = headerDiscount > 0
      ? new Decimal(subtotal).mul(new Decimal(1).minus(new Decimal(headerDiscount).div(100))).toNumber()
      : subtotal;
    return new Decimal(discountedSubtotal).mul(taxRate).div(100).toDP(0).toNumber();
  },

  getGrandTotal: () => {
    const subtotal = get().getSubtotal();
    const { headerDiscount, pointsRedeemed } = get();
    const discountedSubtotal = headerDiscount > 0
      ? new Decimal(subtotal).mul(new Decimal(1).minus(new Decimal(headerDiscount).div(100))).toNumber()
      : subtotal;
    const total = new Decimal(discountedSubtotal).plus(get().getTaxTotal()).toNumber();
    return pointsRedeemed > 0 ? Math.max(0, new Decimal(total).minus(pointsRedeemed).toNumber()) : total;
  },

  clear: () => set({ ...initialState, saleDate: getServerToday() }),
}));
