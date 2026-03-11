import { apiClient } from '@/lib/api-client';

export interface ReorderSuggestion {
  productId: string;
  productCode: string;
  productName: string;
  currentStock: number;
  minStock: number;
  maxStock: number;
  unit: string;
  purchasePrice: number;
  orderQty: number;
  supplierCode?: string;
  categoryName?: string;
}

export interface ReorderMovement {
  productId: string;
  productCode: string;
  productName: string;
  movementIn: number;
  movementOut: number;
  currentStock: number;
  unit: string;
}

export interface ReorderHistory {
  orderDate: string;
  productCode: string;
  productName: string;
  orderQty: number;
  unit: string;
}

export const reorderService = {
  async getSuggestions(
    params?: { supplierId?: string; categoryId?: number; showAll?: boolean },
    token?: string,
  ): Promise<ReorderSuggestion[]> {
    const qs = new URLSearchParams();
    if (params?.supplierId) qs.set('supplierId', params.supplierId);
    if (params?.categoryId) qs.set('categoryId', String(params.categoryId));
    if (params?.showAll) qs.set('showAll', 'true');
    const res = await apiClient.get<{ data: ReorderSuggestion[] }>(`/reorder/suggestions?${qs.toString()}`, { token });
    return Array.isArray(res) ? res : (res as any).data ?? res;
  },

  async calculate(
    data: { method: 'stockMax' | 'movement'; dateFrom?: string; dateTo?: string; supplierId?: string; categoryId?: number; showAll?: boolean },
    token?: string,
  ): Promise<ReorderSuggestion[]> {
    const res = await apiClient.post<{ data: ReorderSuggestion[] }>('/reorder/calculate', data, { token });
    return Array.isArray(res) ? res : (res as any).data ?? res;
  },

  async getMovement(
    params: { dateFrom: string; dateTo: string; supplierId?: string; categoryId?: number; showAll?: boolean },
    token?: string,
  ): Promise<ReorderMovement[]> {
    const qs = new URLSearchParams();
    qs.set('dateFrom', params.dateFrom);
    qs.set('dateTo', params.dateTo);
    if (params.supplierId) qs.set('supplierId', params.supplierId);
    if (params.categoryId) qs.set('categoryId', String(params.categoryId));
    if (params.showAll) qs.set('showAll', 'true');
    const res = await apiClient.get<{ data: ReorderMovement[] }>(`/reorder/movement?${qs.toString()}`, { token });
    return Array.isArray(res) ? res : (res as any).data ?? res;
  },

  async saveReorder(
    data: { items: Array<{ productId: string; orderQty: number; purchasePrice: number }> },
    token?: string,
  ): Promise<{ message: string; count: number }> {
    return apiClient.put('/reorder', data, { token });
  },

  async getHistory(
    params: { dateFrom: string; dateTo: string },
    token?: string,
  ): Promise<ReorderHistory[]> {
    const qs = new URLSearchParams();
    qs.set('dateFrom', params.dateFrom);
    qs.set('dateTo', params.dateTo);
    const res = await apiClient.get<{ data: ReorderHistory[] }>(`/reorder/history?${qs.toString()}`, { token });
    return Array.isArray(res) ? res : (res as any).data ?? res;
  },
};
