import { apiClient } from '@/lib/api-client';
import type { PaginationQuery, PaginatedResult } from '@kompres/shared';

export interface SaleReturn {
  id: string;
  returnDate: string;
  saleHeaderId: string;
  productId: string;
  quantity: number;
  reason?: string;
  product?: { code: string; name: string };
  saleHeader?: { invoiceNumber: string };
}

export interface PurchaseReturn {
  id: string;
  returnDate: string;
  purchaseHeaderId: string;
  productId: string;
  quantity: number;
  reason?: string;
  product?: { code: string; name: string };
  purchaseHeader?: { invoiceNumber: string };
}

export const returnsService = {
  async getSaleReturns(params?: PaginationQuery & { from?: string; to?: string }, token?: string): Promise<PaginatedResult<SaleReturn>> {
    const qs = new URLSearchParams();
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    if (params?.search) qs.set('search', params.search);
    if (params?.from) qs.set('dateFrom', params.from);
    if (params?.to) qs.set('dateTo', params.to);
    const res = await apiClient.get<{ data: SaleReturn[]; meta: PaginatedResult<SaleReturn>['meta'] }>(
      `/returns/sales?${qs.toString()}`,
      { token },
    );
    return { data: res?.data ?? [], meta: res?.meta ?? { total: 0, page: 1, limit: 10, totalPages: 0 } };
  },

  async createSaleReturn(
    data: {
      saleHeaderId?: string;
      deductPoints?: boolean;
      returnMode?: 'cash' | 'deposit' | 'points';
      items: Array<{ productId: string; quantity: number; reason?: string }>
    },
    token?: string,
  ): Promise<SaleReturn[]> {
    const res = await apiClient.post<{ message: string; data: SaleReturn[] }>('/returns/sales', data, { token });
    return res?.data;
  },

  async getPurchaseReturns(params?: PaginationQuery & { from?: string; to?: string }, token?: string): Promise<PaginatedResult<PurchaseReturn>> {
    const qs = new URLSearchParams();
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    if (params?.search) qs.set('search', params.search);
    if (params?.from) qs.set('dateFrom', params.from);
    if (params?.to) qs.set('dateTo', params.to);
    const res = await apiClient.get<{ data: PurchaseReturn[]; meta: PaginatedResult<PurchaseReturn>['meta'] }>(
      `/returns/purchases?${qs.toString()}`,
      { token },
    );
    return { data: res?.data ?? [], meta: res?.meta ?? { total: 0, page: 1, limit: 10, totalPages: 0 } };
  },

  async createPurchaseReturn(
    data: { purchaseHeaderId: string; items: Array<{ productId: string; quantity: number; reason?: string }> },
    token?: string,
  ): Promise<PurchaseReturn[]> {
    const res = await apiClient.post<{ message: string; data: PurchaseReturn[] }>('/returns/purchases', data, { token });
    return res?.data;
  },
};
