import { apiClient } from '@/lib/api-client';
import type { PaginationQuery, PaginatedResult } from '@kompres/shared';

export interface Supplier {
  id: string;
  code: string;
  name: string;
  address: string;
  phone: string;
  outstandingAp: string;
}

export const suppliersService = {
  async getSuppliers(params?: PaginationQuery, token?: string): Promise<PaginatedResult<Supplier>> {
    const qs = new URLSearchParams();
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    if (params?.search) qs.set('search', params.search);
    return apiClient.get<PaginatedResult<Supplier>>(`/suppliers?${qs.toString()}`, { token });
  },
};
