import { apiClient } from '@/lib/api-client';

interface ReportParams {
  from: string;
  to: string;
  groupBy?: string;
  token: string;
}

function buildQs(params: ReportParams): string {
  const qs = new URLSearchParams();
  qs.set('from', params.from);
  qs.set('to', params.to);
  if (params.groupBy) qs.set('groupBy', params.groupBy);
  return qs.toString();
}

async function fetchReport<T>(endpoint: string, params: ReportParams): Promise<T[]> {
  const res = await apiClient.get<{ data: T[] }>(
    `/reports/${endpoint}?${buildQs(params)}`,
    { token: params.token },
  );
  return res.data;
}

// Sales Reports
export interface SalesReportRow {
  key: string;
  label: string;
  count: number;
  total: number;
  cost?: number;
  profit?: number;
}

export interface SalesDetailRow {
  invoiceNumber: string;
  saleDate: string;
  customerName: string;
  salesmanName: string;
  paymentType: string;
  total: number;
  cost?: number;
  profit?: number;
}

export interface DailySummaryRow {
  date: string;
  transactionCount: number;
  total: number;
  cost?: number;
  profit?: number;
}

// Purchase Reports
export interface PurchaseReportRow {
  key: string;
  label: string;
  count: number;
  total: number;
}

export interface PurchaseDetailRow {
  invoiceNumber: string;
  purchaseDate: string;
  supplierName: string;
  paymentType: string;
  total: number;
}

// Return Reports
export interface ReturnReportRow {
  key: string;
  label: string;
  count: number;
  total: number;
}

// Finance Reports
export interface CollectionRow {
  invoiceNumber: string;
  saleDate: string;
  dueDate: string;
  customerName: string;
  total: number;
  paid: number;
  remaining: number;
}

export interface CashierSettlementRow {
  operatorName: string;
  totalSales: number;
  totalDeposits: number;
  totalCash: number;
}

export interface ProfitLossRow {
  category: string;
  amount: number;
}

// Inventory Reports
export interface StockValuationRow {
  productCode: string;
  productName: string;
  unit: string;
  stock: number;
  avgCost: number;
  totalValue: number;
}

export interface AdjustmentReportRow {
  adjustmentDate: string;
  productCode: string;
  productName: string;
  quantity: number;
  reason: string;
  operatorName: string;
}

export const reportsService = {
  // Sales
  salesByCustomer: (p: ReportParams) => fetchReport<SalesReportRow>('sales/by-customer', p),
  salesByProduct: (p: ReportParams) => fetchReport<SalesReportRow>('sales/by-product', p),
  salesByOperator: (p: ReportParams) => fetchReport<SalesReportRow>('sales/by-operator', p),
  salesBySalesman: (p: ReportParams) => fetchReport<SalesReportRow>('sales/by-salesman', p),
  salesByCategory: (p: ReportParams) => fetchReport<SalesReportRow>('sales/by-category', p),
  salesDailySummary: (p: ReportParams) => fetchReport<DailySummaryRow>('sales/daily-summary', p),
  salesDetailed: (p: ReportParams) => fetchReport<SalesDetailRow>('sales/detailed', p),

  // Purchases
  purchasesBySupplier: (p: ReportParams) => fetchReport<PurchaseReportRow>('purchases/by-supplier', p),
  purchasesByProduct: (p: ReportParams) => fetchReport<PurchaseReportRow>('purchases/by-product', p),
  purchasesDetailed: (p: ReportParams) => fetchReport<PurchaseDetailRow>('purchases/detailed', p),

  // Returns
  returnsSales: (p: ReportParams) => fetchReport<ReturnReportRow>('returns/sales', p),
  returnsPurchases: (p: ReportParams) => fetchReport<ReturnReportRow>('returns/purchases', p),

  // Finance
  collections: (p: ReportParams) => fetchReport<CollectionRow>('finance/collections', p),
  cashierSettlement: (p: ReportParams) => fetchReport<CashierSettlementRow>('finance/cashier-settlement', p),
  profitLoss: (p: ReportParams) => fetchReport<ProfitLossRow>('finance/profit-loss', p),

  // Inventory
  stockValuation: (p: ReportParams) => fetchReport<StockValuationRow>('inventory/stock-valuation', p),
  adjustments: (p: ReportParams) => fetchReport<AdjustmentReportRow>('inventory/adjustments', p),
};
