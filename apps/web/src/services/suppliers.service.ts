import { apiClient } from '@/lib/api-client';
import type { PaginationQuery, PaginatedResult } from '@kompres/shared';

export interface Supplier {
  id: string;
  code: string;
  name: string;
  address: string;
  phone: string;
  outstandingAp: string;
  contactPerson?: string;
  isActive?: boolean;
}

export const suppliersService = {
  async getSuppliers(params?: PaginationQuery, token?: string): Promise<PaginatedResult<Supplier>> {
    const qs = new URLSearchParams();
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    if (params?.search) qs.set('search', params.search);
    return apiClient.get<PaginatedResult<Supplier>>(`/suppliers?${qs.toString()}`, { token });
  },

  async getSupplier(id: string, token?: string): Promise<Supplier> {
    const res = await apiClient.get<{ message: string; data: Supplier }>(`/suppliers/${id}`, { token });
    return res?.data;
  },

  async createSupplier(data: Partial<Supplier>, token?: string): Promise<Supplier> {
    const res = await apiClient.post<{ message: string; data: Supplier }>('/suppliers', data, { token });
    return res?.data;
  },

  async updateSupplier(id: string, data: Partial<Supplier>, token?: string): Promise<Supplier> {
    const res = await apiClient.put<{ message: string; data: Supplier }>(`/suppliers/${id}`, data, { token });
    return res?.data;
  },

  async deleteSupplier(id: string, token?: string): Promise<void> {
    await apiClient.delete(`/suppliers/${id}`, undefined, { token });
  },

  async getPurchaseHistory(id: string, params?: { page?: number; limit?: number }, token?: string) {
    const qs = new URLSearchParams();
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    return apiClient.get<any>(`/suppliers/${id}/purchases?${qs.toString()}`, { token });
  },
};
