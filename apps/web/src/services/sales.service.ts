import { apiClient } from '@/lib/api-client';

export interface CreateSalePayload {
  customerId: string;
  salesmanId?: string;
  paymentType?: string;
  downPayment?: number;
  taxRate?: number;
  saleDate?: string;
  dueDate?: string;
  totalPaid?: number;
  notes?: string;
  cardNumber?: string;
  bankName?: string;
  items: Array<{
    productId: string;
    quantity: number;
    sellPrice?: number;
    discountPct?: number;
    taxPct?: number;
    isPromo?: boolean;
  }>;
}

export interface Sale {
  id: string;
  invoiceNumber: string;
  saleDate: string;
  customerId: string;
  salesmanId?: string;
  paymentType: string;
  total: string;
  downPayment: string;
  totalPaid: string;
  remaining: string;
  notes?: string;
  customer?: { code: string; name: string };
  items?: Array<{
    productId: string;
    quantity: number;
    sellPrice: string;
    discountPct: number;
    taxPct: number;
    product?: { code: string; name: string };
  }>;
}

export const salesService = {
  async createSale(payload: CreateSalePayload, token: string) {
    return apiClient.post<{ message: string; data: { id: string; invoiceNumber: string } }>(
      '/sales',
      payload,
      { token }
    );
  },

  async getSale(id: string, token: string): Promise<Sale> {
    const res = await apiClient.get<{ message: string; data: Sale }>(`/sales/${id}`, { token });
    return res.data;
  },

  async cancelSale(id: string, reason: string, token: string) {
    return apiClient.delete<{ message: string }>(
      `/sales/${id}/cancel`,
      { reason },
      { token }
    );
  },
};
