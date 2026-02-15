import { apiClient } from '@/lib/api-client';

export interface PurchaseOrder {
  id: string;
  orderNumber: string;
  orderDate: string;
  supplierId: string;
  status: string;
  notes?: string;
  operator: string;
  supplier?: { id: string; code: string; name: string };
  details?: PurchaseOrderDetail[];
}

export interface PurchaseOrderDetail {
  id: string;
  productId: string;
  quantity: number;
  receivedQty: number;
  unitPrice: number;
  product?: { id: string; code: string; name: string; unit: string };
}

export const purchaseOrdersService = {
  async getOrders(
    params?: { page?: number; limit?: number; status?: string; supplierId?: string },
    token?: string,
  ) {
    const qs = new URLSearchParams();
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    if (params?.status) qs.set('status', params.status);
    if (params?.supplierId) qs.set('supplierId', params.supplierId);
    const res = await apiClient.get<{ data: PurchaseOrder[]; meta: any }>(`/orders?${qs.toString()}`, { token });
    return res;
  },

  async getOrder(id: string, token?: string) {
    const res = await apiClient.get<{ data: PurchaseOrder }>(`/orders/${id}`, { token });
    return res?.data;
  },

  async createOrder(data: any, token?: string) {
    const res = await apiClient.post<{ message: string; data: PurchaseOrder }>('/orders', data, { token });
    return res?.data;
  },

  async receiveOrder(id: string, token?: string) {
    const res = await apiClient.post<{ message: string; data: any }>(`/orders/${id}/receive`, {}, { token });
    return res?.data;
  },
};
