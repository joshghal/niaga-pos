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
  creditLimit?: string;
  categoryId?: number;
  isBranch?: boolean;
  isActive?: boolean;
  excludePoints?: boolean;
  points?: string;
  depositBalance?: string;
  category?: { id: number; name: string };
}

export interface CustomerDetail extends Customer {
  creditLimit: string;
  depositBalance?: string;
}

export interface CustomerTransaction {
  id: string;
  invoiceNumber: string;
  saleDate: string;
  total: string;
  paymentType: string;
  settlement: string;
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

  async createCustomer(data: Partial<Customer>, token?: string): Promise<Customer> {
    const res = await apiClient.post<{ message: string; data: Customer }>('/customers', data, { token });
    return res?.data;
  },

  async updateCustomer(id: string, data: Partial<Customer>, token?: string): Promise<Customer> {
    const res = await apiClient.put<{ message: string; data: Customer }>(`/customers/${id}`, data, { token });
    return res?.data;
  },

  async deleteCustomer(id: string, token?: string): Promise<void> {
    await apiClient.delete(`/customers/${id}`, undefined, { token });
  },

  async getTransactions(id: string, params?: PaginationQuery, token?: string): Promise<PaginatedResult<CustomerTransaction>> {
    const qs = new URLSearchParams();
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    const res = await apiClient.get<{ data: CustomerTransaction[]; meta: PaginatedResult<CustomerTransaction>['meta'] }>(
      `/customers/${id}/transactions?${qs.toString()}`,
      { token },
    );
    return { data: res?.data ?? [], meta: res?.meta ?? { total: 0, page: 1, limit: 10, totalPages: 0 } };
  },
};
