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

export const salesService = {
  async createSale(payload: CreateSalePayload, token: string) {
    return apiClient.post<{ message: string; data: { id: string; invoiceNumber: string } }>(
      '/sales',
      payload,
      { token }
    );
  },

  async cancelSale(id: string, reason: string, token: string) {
    return apiClient.delete<{ message: string }>(
      `/sales/${id}/cancel`,
      { reason },
      { token }
    );
  },
};
