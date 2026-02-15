'use client';

import { type ColumnDef } from '@tanstack/react-table';
import { ReportPage } from '@/components/shared/report-page';
import { apiClient } from '@/lib/api-client';

interface MonthlySalesRecord {
  month: string;
  totalSales: number;
  totalReturns: number;
  netSales: number;
  transactionCount: number;
}

const columns: ColumnDef<MonthlySalesRecord>[] = [
  {
    accessorKey: 'month',
    header: 'Bulan',
  },
  {
    accessorKey: 'totalSales',
    header: 'Total Penjualan',
    cell: ({ row }) => row.original.totalSales.toLocaleString('id-ID'),
  },
  {
    accessorKey: 'totalReturns',
    header: 'Total Retur',
    cell: ({ row }) => row.original.totalReturns.toLocaleString('id-ID'),
  },
  {
    accessorKey: 'netSales',
    header: 'Penjualan Bersih',
    cell: ({ row }) => row.original.netSales.toLocaleString('id-ID'),
  },
  {
    accessorKey: 'transactionCount',
    header: 'Jumlah Transaksi',
    cell: ({ row }) => row.original.transactionCount.toLocaleString('id-ID'),
  },
];

async function fetchMonthlySales(params: { from: string; to: string; token: string }): Promise<MonthlySalesRecord[]> {
  try {
    // Aggregate daily summary by month client-side
    // TODO: Could be optimized with a dedicated backend endpoint
    const res = await apiClient.get<{ data: any[] }>(`/reports/sales/daily-summary?dateFrom=${params.from}&dateTo=${params.to}`, { token: params.token });

    const monthlyMap = new Map<string, { totalSales: number; totalReturns: number; transactionCount: number }>();

    (res?.data ?? []).forEach((day: any) => {
      const monthKey = day.date.slice(0, 7); // YYYY-MM
      const existing = monthlyMap.get(monthKey) || { totalSales: 0, totalReturns: 0, transactionCount: 0 };
      monthlyMap.set(monthKey, {
        totalSales: existing.totalSales + (Number(day.totalSales) || 0),
        totalReturns: existing.totalReturns + (Number(day.totalReturns) || 0),
        transactionCount: existing.transactionCount + (Number(day.transactionCount) || 0),
      });
    });

    return Array.from(monthlyMap.entries()).map(([month, data]) => ({
      month,
      totalSales: data.totalSales,
      totalReturns: data.totalReturns,
      netSales: data.totalSales - data.totalReturns,
      transactionCount: data.transactionCount,
    })).sort((a, b) => a.month.localeCompare(b.month));
  } catch {
    return [];
  }
}

export default function MonthlySalesReportPage() {
  return (
    <ReportPage<MonthlySalesRecord>
      title="Ringkasan Penjualan Bulanan"
      columns={columns}
      fetchFn={fetchMonthlySales}
      grandTotal={(data) => ({
        'Total Penjualan': data.reduce((sum, r) => sum + r.totalSales, 0),
        'Total Retur': data.reduce((sum, r) => sum + r.totalReturns, 0),
        'Penjualan Bersih': data.reduce((sum, r) => sum + r.netSales, 0),
      })}
    />
  );
}
