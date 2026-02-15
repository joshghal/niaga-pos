import { apiClient } from '@/lib/api-client';
import type { PaginationQuery, PaginatedResult } from '@kompres/shared';

export interface Salesman {
  id: string;
  code: string;
  name: string;
  address?: string;
  phone?: string;
  commissionRate: string;
  isActive?: boolean;
}

export interface CommissionSummary {
  salesmanId: string;
  totalSales: number;
  totalCommission: number;
  totalPaid: number;
  remaining: number;
}

export const salesmanService = {
  async getSalesman(params?: PaginationQuery, token?: string): Promise<PaginatedResult<Salesman>> {
    const qs = new URLSearchParams();
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    if (params?.search) qs.set('search', params.search);
    return apiClient.get<PaginatedResult<Salesman>>(`/salesman?${qs.toString()}`, { token });
  },

  async getSalesmanById(id: string, token?: string): Promise<Salesman> {
    const res = await apiClient.get<{ message: string; data: Salesman }>(`/salesman/${id}`, { token });
    return res?.data;
  },

  async createSalesman(data: Partial<Salesman>, token?: string): Promise<Salesman> {
    const res = await apiClient.post<{ message: string; data: Salesman }>('/salesman', data, { token });
    return res?.data;
  },

  async updateSalesman(id: string, data: Partial<Salesman>, token?: string): Promise<Salesman> {
    const res = await apiClient.put<{ message: string; data: Salesman }>(`/salesman/${id}`, data, { token });
    return res?.data;
  },

  async deleteSalesman(id: string, token?: string): Promise<void> {
    await apiClient.delete(`/salesman/${id}`, undefined, { token });
  },

  async getCommissionSummary(id: string, token?: string): Promise<CommissionSummary> {
    const res = await apiClient.get<{ data: CommissionSummary }>(`/salesman/${id}/commission-summary`, { token });
    return res?.data;
  },
};
