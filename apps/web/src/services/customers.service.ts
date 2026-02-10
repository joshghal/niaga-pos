import { apiClient } from '@/lib/api-client';
import type { PaginationQuery, PaginatedResult } from '@kompres/shared';

export interface Customer {
  id: string;
  code: string;
  name: string;
  address: string;
  phone: string;
  defaultDiscount: number;
  outstandingAr: string;
  priceType: number;
}

export interface CustomerDetail extends Customer {
  creditLimit: string;
}

export const customersService = {
  async getCustomers(params?: PaginationQuery, token?: string): Promise<PaginatedResult<Customer>> {
    const qs = new URLSearchParams();
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    if (params?.search) qs.set('search', params.search);
    return apiClient.get<PaginatedResult<Customer>>(`/customers?${qs.toString()}`, { token });
  },

  async getCustomer(id: string, token?: string): Promise<CustomerDetail> {
    return apiClient.get<CustomerDetail>(`/customers/${id}`, { token });
  },
};
