import { apiClient } from '@/lib/api-client';
import type { PaginationQuery, PaginatedResult } from '@kompres/shared';

export interface ArPayment {
  id: string;
  paymentDate: string;
  receiptNumber: string;
  saleHeaderId: string;
  amount: string;
  isFullyPaid: boolean;
  saleHeader?: { invoiceNumber: string; customer?: { code: string; name: string } };
}

export interface ApPayment {
  id: string;
  paymentDate: string;
  receiptNumber: string;
  purchaseHeaderId: string;
  amount: string;
  isFullyPaid: boolean;
  purchaseHeader?: { invoiceNumber: string; supplier?: { code: string; name: string } };
}

export interface OutstandingInvoice {
  id: string;
  invoiceNumber: string;
  date: string;
  total: string;
  paid: string;
  remaining: string;
  dueDate?: string;
  customer?: { code: string; name: string };
  supplier?: { code: string; name: string };
}

export interface Giro {
  id: string;
  giroNumber: string;
  bankName: string;
  amount: string;
  issueDate: string;
  dueDate: string;
  status: string;
  saleHeaderId?: string;
  purchaseHeaderId?: string;
}

export const paymentsService = {
  // AR (Receivables)
  async getArPayments(params?: PaginationQuery, token?: string): Promise<PaginatedResult<ArPayment>> {
    const qs = new URLSearchParams();
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    if (params?.search) qs.set('search', params.search);
    const res = await apiClient.get<{ data: ArPayment[]; meta: PaginatedResult<ArPayment>['meta'] }>(
      `/payments/receivables?${qs.toString()}`,
      { token },
    );
    return { data: res?.data ?? [], meta: res?.meta ?? { total: 0, page: 1, limit: 10, totalPages: 0 } };
  },

  async getOutstandingAr(params?: PaginationQuery, token?: string): Promise<PaginatedResult<OutstandingInvoice>> {
    const qs = new URLSearchParams();
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    if (params?.search) qs.set('customerId', params.search);
    const res = await apiClient.get<{ data: any[]; meta: PaginatedResult<OutstandingInvoice>['meta'] }>(
      `/payments/receivables/outstanding?${qs.toString()}`,
      { token },
    );
    const data = (res?.data ?? []).map((inv: any) => ({
      ...inv,
      date: inv.date || inv.saleDate || inv.purchaseDate || '',
      paid: String(inv.paid ?? inv.totalPaid ?? 0),
      remaining: String(inv.remaining ?? inv.outstanding ?? 0),
      total: String(inv.total ?? 0),
    }));
    return { data, meta: res?.meta ?? { total: 0, page: 1, limit: 10, totalPages: 0 } };
  },

  async payReceivable(
    data: {
      saleHeaderId: string;
      paymentDate: string;
      amount: number;
      notes?: string;
      paymentMethod?: string;
      bankName?: string;
      giroNumber?: string;
      giroDueDate?: string;
    },
    token?: string,
  ): Promise<{ data: ArPayment; isFullyPaid: boolean }> {
    const res = await apiClient.post<{ message: string; data: ArPayment & { isFullyPaid: boolean } }>(
      '/payments/receivables',
      data,
      { token },
    );
    return { data: res.data, isFullyPaid: res.data.isFullyPaid };
  },

  // AP (Payables)
  async getApPayments(params?: PaginationQuery, token?: string): Promise<PaginatedResult<ApPayment>> {
    const qs = new URLSearchParams();
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    const res = await apiClient.get<{ data: ApPayment[]; meta: PaginatedResult<ApPayment>['meta'] }>(
      `/payments/payables?${qs.toString()}`,
      { token },
    );
    return { data: res?.data ?? [], meta: res?.meta ?? { total: 0, page: 1, limit: 10, totalPages: 0 } };
  },

  async getOutstandingAp(params?: PaginationQuery, token?: string): Promise<PaginatedResult<OutstandingInvoice>> {
    const qs = new URLSearchParams();
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    if (params?.search) qs.set('supplierId', params.search);
    const res = await apiClient.get<{ data: any[]; meta: PaginatedResult<OutstandingInvoice>['meta'] }>(
      `/payments/payables/outstanding?${qs.toString()}`,
      { token },
    );
    const data = (res?.data ?? []).map((inv: any) => ({
      ...inv,
      date: inv.date || inv.purchaseDate || inv.saleDate || '',
      paid: String(inv.paid ?? inv.totalPaid ?? 0),
      remaining: String(inv.remaining ?? inv.outstanding ?? 0),
      total: String(inv.total ?? 0),
    }));
    return { data, meta: res?.meta ?? { total: 0, page: 1, limit: 10, totalPages: 0 } };
  },

  async payPayable(
    data: {
      purchaseHeaderId: string;
      paymentDate: string;
      amount: number;
      notes?: string;
      paymentMethod?: string;
      bankName?: string;
      giroNumber?: string;
      giroDueDate?: string;
    },
    token?: string,
  ): Promise<{ data: ApPayment; isFullyPaid: boolean }> {
    const res = await apiClient.post<{ message: string; data: ApPayment & { isFullyPaid: boolean } }>(
      '/payments/payables',
      data,
      { token },
    );
    return { data: res.data, isFullyPaid: res.data.isFullyPaid };
  },

  // Multi-Invoice Payments
  async payReceivableMulti(
    data: {
      paymentDate: string;
      paymentMethod?: string;
      bankName?: string;
      allocations: Array<{ saleHeaderId: string; amount: number }>;
    },
    token?: string,
  ) {
    const res = await apiClient.post<{ message: string; data: any }>(
      '/payments/receivables/multi',
      data,
      { token },
    );
    return res?.data;
  },

  async payPayableMulti(
    data: {
      paymentDate: string;
      paymentMethod?: string;
      bankName?: string;
      allocations: Array<{ purchaseHeaderId: string; amount: number }>;
    },
    token?: string,
  ) {
    const res = await apiClient.post<{ message: string; data: any }>(
      '/payments/payables/multi',
      data,
      { token },
    );
    return res?.data;
  },

  async batchSettleReceivables(
    data: { customerId: string; paymentDate: string },
    token?: string,
  ) {
    const res = await apiClient.post<{ message: string; data: any }>(
      '/payments/receivables/batch',
      data,
      { token },
    );
    return res?.data;
  },

  // Giro
  async getGirosReceivable(params?: PaginationQuery, token?: string): Promise<PaginatedResult<Giro>> {
    const qs = new URLSearchParams();
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    const res = await apiClient.get<{ data: Giro[]; meta: PaginatedResult<Giro>['meta'] }>(
      `/payments/giros/receivables?${qs.toString()}`,
      { token },
    );
    return { data: res?.data ?? [], meta: res?.meta ?? { total: 0, page: 1, limit: 10, totalPages: 0 } };
  },

  async getGirosPayable(params?: PaginationQuery, token?: string): Promise<PaginatedResult<Giro>> {
    const qs = new URLSearchParams();
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    const res = await apiClient.get<{ data: Giro[]; meta: PaginatedResult<Giro>['meta'] }>(
      `/payments/giros/payables?${qs.toString()}`,
      { token },
    );
    return { data: res?.data ?? [], meta: res?.meta ?? { total: 0, page: 1, limit: 10, totalPages: 0 } };
  },

  async createGiroReceivable(
    data: { saleHeaderId: string; giroNumber: string; bankName: string; amount: number; issueDate: string; dueDate: string },
    token?: string,
  ): Promise<Giro> {
    const res = await apiClient.post<{ message: string; data: Giro }>('/payments/giros/receivables', data, { token });
    return res?.data;
  },

  async createGiroPayable(
    data: { purchaseHeaderId: string; giroNumber: string; bankName: string; amount: number; issueDate: string; dueDate: string },
    token?: string,
  ): Promise<Giro> {
    const res = await apiClient.post<{ message: string; data: Giro }>('/payments/giros/payables', data, { token });
    return res?.data;
  },

  async clearGiroReceivable(id: string, token?: string): Promise<Giro> {
    const res = await apiClient.patch<{ message: string; data: Giro }>(`/payments/giros/receivables/${id}/clear`, {}, { token });
    return res?.data;
  },

  async bounceGiroReceivable(id: string, reason: string, token?: string): Promise<Giro> {
    const res = await apiClient.patch<{ message: string; data: Giro }>(`/payments/giros/receivables/${id}/bounce`, { reason }, { token });
    return res?.data;
  },

  async clearGiroPayable(id: string, token?: string): Promise<Giro> {
    const res = await apiClient.patch<{ message: string; data: Giro }>(`/payments/giros/payables/${id}/clear`, {}, { token });
    return res?.data;
  },

  async bounceGiroPayable(id: string, reason: string, token?: string): Promise<Giro> {
    const res = await apiClient.patch<{ message: string; data: Giro }>(`/payments/giros/payables/${id}/bounce`, { reason }, { token });
    return res?.data;
  },
};
