import { apiClient } from '@/lib/api-client';
import type { PaginationQuery, PaginatedResult } from '@kompres/shared';

export interface StockAdjustment {
  id: string;
  adjustmentDate: string;
  productId: string;
  quantity: number;
  reason: string;
  operatorId: string;
  product?: { code: string; name: string; unit: string; stockActual: string };
  operator?: { fullName: string };
}

export interface StockTransfer {
  id: string;
  transferDate: string;
  transferType: string;
  productId: string;
  quantity: number;
  sellPrice: string;
  customerId: string;
  notes?: string;
  product?: { code: string; name: string; unit: string };
  customer?: { code: string; name: string };
}

export interface TransferType {
  id: string;
  name: string;
}

export interface StockMutation {
  productId: string;
  productCode: string;
  productName: string;
  beginStock: number;
  purchaseQty: number;
  saleQty: number;
  returnInQty: number;
  returnOutQty: number;
  adjustmentQty: number;
  transferQty: number;
  endStock: number;
}

export const inventoryService = {
  // Adjustments
  async getAdjustments(params?: PaginationQuery & { from?: string; to?: string }, token?: string): Promise<PaginatedResult<StockAdjustment>> {
    const qs = new URLSearchParams();
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    if (params?.from) qs.set('dateFrom', params.from);
    if (params?.to) qs.set('dateTo', params.to);
    const res = await apiClient.get<{ data: StockAdjustment[]; meta: PaginatedResult<StockAdjustment>['meta'] }>(
      `/inventory/adjustments?${qs.toString()}`,
      { token },
    );
    return { data: res?.data ?? [], meta: res?.meta ?? { total: 0, page: 1, limit: 10, totalPages: 0 } };
  },

  async createAdjustment(
    data: { adjustmentDate: string; productId: string; quantity: number; reason: string },
    token?: string,
  ): Promise<StockAdjustment> {
    const res = await apiClient.post<{ message: string; data: StockAdjustment }>('/inventory/adjustments', data, { token });
    return res?.data;
  },

  // Transfers
  async getTransfers(params?: PaginationQuery & { from?: string; to?: string }, token?: string): Promise<PaginatedResult<StockTransfer>> {
    const qs = new URLSearchParams();
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    if (params?.from) qs.set('dateFrom', params.from);
    if (params?.to) qs.set('dateTo', params.to);
    const res = await apiClient.get<{ data: StockTransfer[]; meta: PaginatedResult<StockTransfer>['meta'] }>(
      `/inventory/transfers?${qs.toString()}`,
      { token },
    );
    return { data: res?.data ?? [], meta: res?.meta ?? { total: 0, page: 1, limit: 10, totalPages: 0 } };
  },

  async createTransfer(
    data: {
      transferDate: string;
      transferType: string;
      customerId: string;
      items: Array<{ productId: string; quantity: number; sellPrice: number }>;
      notes?: string;
    },
    token?: string,
  ): Promise<StockTransfer> {
    const res = await apiClient.post<{ message: string; data: StockTransfer }>('/inventory/transfers', data, { token });
    return res?.data;
  },

  // Transfer Types
  async getTransferTypes(token?: string): Promise<TransferType[]> {
    const res = await apiClient.get<TransferType[]>('/inventory/transfer-types', { token });
    return Array.isArray(res) ? res : (res as any)?.data ?? [];
  },

  async createTransferType(data: { name: string }, token?: string): Promise<TransferType> {
    const res = await apiClient.post<{ message: string; data: TransferType }>('/inventory/transfer-types', data, { token });
    return res?.data;
  },

  // Stock Opname
  async submitStockOpname(
    data: { items: { productId: string; physicalCount: number }[]; opnameDate: string },
    token?: string,
  ): Promise<{ message: string }> {
    return apiClient.post<{ message: string }>('/inventory/stock-opname', data, { token });
  },

  // Mutations
  async getMutations(params?: { from?: string; to?: string }, token?: string): Promise<StockMutation[]> {
    const qs = new URLSearchParams();
    if (params?.from) qs.set('dateFrom', params.from);
    if (params?.to) qs.set('dateTo', params.to);
    const res = await apiClient.get<{ data: StockMutation[] }>(`/inventory/mutations?${qs.toString()}`, { token });
    return res?.data;
  },
};
