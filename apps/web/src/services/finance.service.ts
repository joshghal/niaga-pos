import { apiClient } from '@/lib/api-client';
import type { PaginationQuery, PaginatedResult } from '@kompres/shared';

// Cash Transactions
export interface CashTransaction {
  id: string;
  transactionCode: string;
  transactionDate: string;
  direction: 'masuk' | 'keluar';
  amount: string;
  description: string;
  operatorId?: string;
  operator?: { fullName: string };
}

export interface CashSummary {
  totalIn: number;
  totalOut: number;
  balance: number;
}

// Expenses
export interface Expense {
  id: string;
  expenseDate: string;
  description: string;
  amount: string;
  category: string;
}

// Cashier Deposits
export interface CashierDeposit {
  id: string;
  referenceNo: string;
  depositDate: string;
  amount: string;
  cashierName?: string;
  operator?: { fullName: string };
}

// Customer Deposits
export interface CustomerDeposit {
  id: string;
  receiptNumber: string;
  depositDate: string;
  creditAmount: string;
  debitAmount: string;
  notes?: string;
}

// Commission
export interface CommissionPayment {
  id: string;
  referenceNo: string;
  paymentDate: string;
  amount: string;
  salesmanId: string;
  salesman?: { code: string; name: string };
}

export const financeService = {
  // Cash
  async getCash(params?: { from?: string; to?: string }, token?: string): Promise<{ data: CashTransaction[]; summary: CashSummary }> {
    const qs = new URLSearchParams();
    if (params?.from) qs.set('dateFrom', params.from);
    if (params?.to) qs.set('dateTo', params.to);
    return apiClient.get(`/finance/cash?${qs.toString()}`, { token });
  },

  async createCash(
    data: { transactionDate: string; direction: 'masuk' | 'keluar'; amount: number; description: string },
    token?: string,
  ): Promise<CashTransaction> {
    const res = await apiClient.post<{ message: string; data: CashTransaction }>('/finance/cash', data, { token });
    return res?.data;
  },

  async deleteCash(id: string, token?: string): Promise<void> {
    await apiClient.delete(`/finance/cash/${id}`, undefined, { token });
  },

  // Expenses
  async getExpenses(params?: PaginationQuery & { from?: string; to?: string }, token?: string): Promise<PaginatedResult<Expense>> {
    const qs = new URLSearchParams();
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    if (params?.from) qs.set('dateFrom', params.from);
    if (params?.to) qs.set('dateTo', params.to);
    const res = await apiClient.get<{ data: Expense[]; meta: PaginatedResult<Expense>['meta'] }>(
      `/finance/expenses?${qs.toString()}`,
      { token },
    );
    return { data: res?.data ?? [], meta: res?.meta ?? { total: 0, page: 1, limit: 10, totalPages: 0 } };
  },

  async createExpense(
    data: { expenseDate: string; description: string; amount: number; category: string },
    token?: string,
  ): Promise<Expense> {
    const res = await apiClient.post<{ message: string; data: Expense }>('/finance/expenses', data, { token });
    return res?.data;
  },

  async deleteExpense(id: string, token?: string): Promise<void> {
    await apiClient.delete(`/finance/expenses/${id}`, undefined, { token });
  },

  // Cashier Deposits
  async getCashierDeposits(params?: PaginationQuery, token?: string): Promise<PaginatedResult<CashierDeposit>> {
    const qs = new URLSearchParams();
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    const res = await apiClient.get<{ data: CashierDeposit[]; meta: PaginatedResult<CashierDeposit>['meta'] }>(
      `/finance/cashier-deposits?${qs.toString()}`,
      { token },
    );
    return { data: res?.data ?? [], meta: res?.meta ?? { total: 0, page: 1, limit: 10, totalPages: 0 } };
  },

  async createCashierDeposit(
    data: { depositDate: string; amount: number; cashierName?: string },
    token?: string,
  ): Promise<CashierDeposit> {
    const res = await apiClient.post<{ message: string; data: CashierDeposit }>('/finance/cashier-deposits', data, { token });
    return res?.data;
  },

  // Customer Deposits
  async getCustomerDeposits(customerId: string, token?: string): Promise<{ customer: any; data: CustomerDeposit[]; balance: number }> {
    return apiClient.get(`/finance/customer-deposits/${customerId}`, { token });
  },

  async createCustomerDeposit(
    data: { depositDate: string; customerId: string; creditAmount?: number; debitAmount?: number; source?: string; notes?: string },
    token?: string,
  ): Promise<CustomerDeposit> {
    const res = await apiClient.post<{ message: string; data: CustomerDeposit }>('/finance/customer-deposits', data, { token });
    return res?.data;
  },

  // Commissions
  async getCommissions(params?: PaginationQuery, token?: string): Promise<PaginatedResult<CommissionPayment>> {
    const qs = new URLSearchParams();
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    const res = await apiClient.get<{ data: CommissionPayment[]; meta: PaginatedResult<CommissionPayment>['meta'] }>(
      `/finance/commissions?${qs.toString()}`,
      { token },
    );
    return { data: res?.data ?? [], meta: res?.meta ?? { total: 0, page: 1, limit: 10, totalPages: 0 } };
  },

  async createCommission(
    data: { paymentDate: string; salesmanId: string; amount: number },
    token?: string,
  ): Promise<CommissionPayment> {
    const res = await apiClient.post<{ message: string; data: CommissionPayment }>('/finance/commissions', data, { token });
    return res?.data;
  },
};
