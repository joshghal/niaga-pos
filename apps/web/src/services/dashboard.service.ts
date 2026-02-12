import { apiClient } from '@/lib/api-client';

export interface DashboardData {
  salesToday: { count: number; total: number; profit?: number };
  purchasesToday: { count: number; total: number };
  receivables: { totalOutstanding: number; overdueCount: number };
  payables: { totalOutstanding: number; overdueCount: number };
  lowStockProducts: Array<{ id: string; code: string; name: string; stockActual: number; minStock: number }>;
  giroDueSoon: Array<{ id: string; giroNumber: string; amount: number; dueDate: string; customerName: string }>;
  overdueGiros: Array<{ id: string; giroNumber: string; amount: number; dueDate: string; customerName: string }>;
  recentSales: Array<{ id: string; invoiceNumber: string; date: string; total: number; customerName: string | null }>;
}

export const dashboardService = {
  async getDashboardData(token?: string): Promise<DashboardData> {
    return apiClient.get<DashboardData>('/dashboard', { token });
  },
};
