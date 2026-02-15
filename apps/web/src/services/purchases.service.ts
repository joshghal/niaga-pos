import { apiClient } from '@/lib/api-client';
import { PurchaseType } from '@kompres/shared';

export interface CreatePurchaseDto {
  supplierId: string;
  purchaseType: PurchaseType;
  taxRate: number;
  downPayment?: number;
  purchaseDate: string;
  invoiceNumber?: string;
  dueDate?: string;
  createKasEntry?: boolean;
  isValidation?: boolean;
  taxInvoiceNo?: string;
  details: Array<{
    productId: string;
    quantity: number;
    purchasePrice: number;
    sellPrice?: number;
    discount1?: number;
    discount2?: number;
    discount3?: number;
    discount4?: number;
    taxPct?: number;
  }>;
}

export const purchasesService = {
  async createPurchase(dto: CreatePurchaseDto, token: string) {
    const res = await apiClient.post<{ message: string; data: { id: string; invoiceNumber: string } }>('/purchases', dto, { token });
    return res?.data;
  },

  async getPurchase(id: string, token: string) {
    return apiClient.get<any>(`/purchases/${id}`, { token });
  },

  async listPurchases(params?: Record<string, string>, token?: string) {
    const qs = new URLSearchParams(params);
    return apiClient.get<{ data: any[]; meta: any }>(`/purchases?${qs.toString()}`, { token });
  },

  async updatePurchase(id: string, dto: Partial<CreatePurchaseDto>, token: string) {
    return apiClient.put<{ id: string; invoiceNumber: string }>(`/purchases/${id}`, dto, { token });
  },
};
