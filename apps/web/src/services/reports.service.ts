import { apiClient } from '@/lib/api-client';

interface ReportParams {
  from: string;
  to: string;
  groupBy?: string;
  token: string;
}

function buildQs(params: ReportParams): string {
  const qs = new URLSearchParams();
  qs.set('dateFrom', params.from);
  qs.set('dateTo', params.to);
  if (params.groupBy) qs.set('groupBy', params.groupBy);
  return qs.toString();
}

async function fetchReport<T>(endpoint: string, params: ReportParams): Promise<T[]> {
  const res = await apiClient.get<{ data: any[] }>(
    `/reports/${endpoint}?${buildQs(params)}`,
    { token: params.token },
  );
  // Normalize API field names to FE expected shape
  return (res?.data ?? []).map((row: any) => ({
    ...row,
    key: row.key ?? row.customerId ?? row.productId ?? row.supplierId ?? row.salesmanId ?? row.categoryId ?? '',
    label: row.label ?? row.customerName ?? row.productName ?? row.supplierName ?? row.salesmanName ?? row.categoryName ?? row.operatorName ?? '',
    count: row.count ?? row.totalInvoices ?? row.totalTransactions ?? 0,
    total: row.total ?? row.totalSales ?? row.totalPurchases ?? row.totalReturns ?? 0,
    profit: row.profit ?? row.totalProfit ?? 0,
    cost: row.cost ?? row.totalCost ?? 0,
  })) as T[];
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
  stockActual: number;
  stockValue: number;
}

export interface AdjustmentReportRow {
  adjustmentDate: string;
  productCode: string;
  productName: string;
  quantity: number;
  reason: string;
  operatorName: string;
}

// Aging Reports
export interface AgingRow {
  customerName?: string;
  supplierName?: string;
  current: number;
  days30: number;
  days60: number;
  days90: number;
  over90: number;
  total: number;
}

// Stock Card
export interface StockCardRow {
  date: string;
  type: string;
  reference: string;
  qtyIn: number;
  qtyOut: number;
  balance: number;
}

// Voided Invoices
export interface VoidedInvoiceRow {
  cancellationNo: string;
  invoiceNumber: string;
  customerName: string;
  saleDate: string;
  total: number;
  reason: string;
  operator: string;
  cancelledAt: string;
}

// Cashier Summary
export interface CashierSummaryData {
  salesTotal: number;
  returnsTotal: number;
  expensesTotal: number;
  depositsReceived: number;
  expectedCash: number;
  difference: number;
}

// Tax PKP
export interface TaxPkpRow {
  invoiceNumber: string;
  saleDate: string;
  customerCode: string;
  customerName: string;
  productCode: string;
  productName: string;
  qty: number;
  dpp: number;
  ppn: number;
  total: number;
}

// Customer × Product
export interface CustomerProductRow {
  customerCode: string;
  customerName: string;
  productCode: string;
  productName: string;
  totalQty: number;
  totalSales: number;
}

// Annual Profit Loss
export interface AnnualProfitLossRow {
  month: number;
  sales: number;
  purchases: number;
  expenses: number;
  grossProfit: number;
  netProfit: number;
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

  // Aging
  arAging: async (token: string): Promise<AgingRow[]> => {
    const res = await apiClient.get<{ data: AgingRow[] }>('/reports/ar-aging', { token });
    return res?.data ?? [];
  },
  apAging: async (token: string): Promise<AgingRow[]> => {
    const res = await apiClient.get<{ data: AgingRow[] }>('/reports/ap-aging', { token });
    return res?.data ?? [];
  },

  // Stock Card
  stockCard: async (params: { productId: string; startDate: string; endDate: string; token: string }): Promise<StockCardRow[]> => {
    const qs = new URLSearchParams();
    qs.set('productId', params.productId);
    qs.set('startDate', params.startDate);
    qs.set('endDate', params.endDate);
    const res = await apiClient.get<{ data: StockCardRow[] }>(`/reports/stock-card?${qs.toString()}`, { token: params.token });
    return res?.data ?? [];
  },

  // Voided Invoices
  voidedInvoices: (p: ReportParams) => fetchReport<VoidedInvoiceRow>('voided-invoices', p),

  // Cashier Summary
  cashierSummary: async (params: { date: string; cashierId?: string; token: string }): Promise<CashierSummaryData> => {
    const qs = new URLSearchParams();
    qs.set('date', params.date);
    if (params.cashierId) qs.set('cashierId', params.cashierId);
    return apiClient.get<CashierSummaryData>(`/finance/cashier-summary?${qs.toString()}`, { token: params.token });
  },

  // Tax PKP
  taxPkp: async (params: { from: string; to: string; token: string }): Promise<TaxPkpRow[]> => {
    const res = await apiClient.get<{ data: TaxPkpRow[] }>(
      `/reports/tax/pkp?dateFrom=${params.from}&dateTo=${params.to}`,
      { token: params.token },
    );
    return res?.data ?? [];
  },

  // Customer × Product cross report
  customerProduct: async (params: { from: string; to: string; token: string }): Promise<CustomerProductRow[]> => {
    const res = await apiClient.get<{ data: CustomerProductRow[] }>(
      `/reports/sales/customer-product?dateFrom=${params.from}&dateTo=${params.to}`,
      { token: params.token },
    );
    return res?.data ?? [];
  },

  // Stock Transfers
  stockTransfers: async (params: { from: string; to: string; view: string; token: string }): Promise<any[]> => {
    const res = await apiClient.get<{ data: any[] }>(
      `/reports/inventory/transfers?view=${params.view}&dateFrom=${params.from}&dateTo=${params.to}`,
      { token: params.token },
    );
    return res?.data ?? [];
  },

  // Annual Profit Loss
  annualProfitLoss: async (params: { year: number; token: string }): Promise<AnnualProfitLossRow[]> => {
    const res = await apiClient.get<{ year: number; months: AnnualProfitLossRow[]; totals: any }>(
      `/reports/finance/profit-loss-annual?year=${params.year}`,
      { token: params.token },
    );
    return res.months;
  },
};
