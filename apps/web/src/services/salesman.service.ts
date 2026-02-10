import { apiClient } from '@/lib/api-client';
import type { PaginationQuery, PaginatedResult } from '@kompres/shared';

export interface Salesman {
  id: string;
  code: string;
  name: string;
  commissionRate: string;
}

export const salesmanService = {
  async getSalesman(params?: PaginationQuery, token?: string): Promise<PaginatedResult<Salesman>> {
    const qs = new URLSearchParams();
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    if (params?.search) qs.set('search', params.search);
    return apiClient.get<PaginatedResult<Salesman>>(`/salesman?${qs.toString()}`, { token });
  },
};
