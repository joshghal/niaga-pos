'use client';

import { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { type ColumnDef } from '@tanstack/react-table';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';
import { ReportPage } from '@/components/shared/report-page';
import { reportsService, type SalesReportRow, type SalesDetailRow, type DailySummaryRow } from '@/services/reports.service';
import { useAuthStore } from '@/hooks/use-auth';
import { useHotkeys } from '@/hooks/use-hotkeys';

type GroupByOption = 'customer' | 'product' | 'operator' | 'salesman' | 'category' | 'daily' | 'detailed';

export default function SalesReportPage() {
  const router = useRouter();
  const [groupBy, setGroupBy] = useState<GroupByOption>('customer');
  const user = useAuthStore((s) => s.user);

  useHotkeys({
    f7: () => window.print(),
    escape: () => router.back(),
  });
  const isAdmin = user?.role === 'admin' || user?.role === 'super_admin';

  // Define columns for each report type
  const summaryColumns: ColumnDef<SalesReportRow>[] = useMemo(() => {
    const labelMap: Record<GroupByOption, string> = {
      customer: 'Pelanggan',
      product: 'Barang',
      operator: 'Operator',
      salesman: 'Salesman',
      category: 'Kategori',
      daily: 'Tanggal',
      detailed: 'Detail',
    };

    const cols: ColumnDef<SalesReportRow>[] = [
      {
        accessorKey: 'label',
        header: labelMap[groupBy] || 'Label',
      },
      {
        accessorKey: 'count',
        header: 'Jumlah Trx',
        cell: ({ row }) => row.original.count.toLocaleString('id-ID'),
      },
      {
        accessorKey: 'total',
        header: 'Total',
        cell: ({ row }) => 'Rp ' + Number(row.original.total).toLocaleString('id-ID'),
      },
    ];

    if (isAdmin) {
      cols.push({
        accessorKey: 'profit',
        header: 'Laba',
        cell: ({ row }) => {
          const profit = row.original.profit ?? 0;
          return 'Rp ' + Number(profit).toLocaleString('id-ID');
        },
      });
    }

    return cols;
  }, [groupBy, isAdmin]);

  const dailyColumns: ColumnDef<DailySummaryRow>[] = useMemo(() => {
    const cols: ColumnDef<DailySummaryRow>[] = [
      {
        accessorKey: 'date',
        header: 'Tanggal',
        cell: ({ row }) => new Date(row.original.date).toLocaleDateString('id-ID'),
      },
      {
        accessorKey: 'transactionCount',
        header: 'Jumlah Trx',
        cell: ({ row }) => row.original.transactionCount.toLocaleString('id-ID'),
      },
      {
        accessorKey: 'total',
        header: 'Total',
        cell: ({ row }) => 'Rp ' + Number(row.original.total).toLocaleString('id-ID'),
      },
    ];

    if (isAdmin) {
      cols.push({
        accessorKey: 'profit',
        header: 'Laba',
        cell: ({ row }) => {
          const profit = row.original.profit ?? 0;
          return 'Rp ' + Number(profit).toLocaleString('id-ID');
        },
      });
    }

    return cols;
  }, [isAdmin]);

  const detailedColumns: ColumnDef<SalesDetailRow>[] = useMemo(() => {
    const cols: ColumnDef<SalesDetailRow>[] = [
      {
        accessorKey: 'invoiceNumber',
        header: 'No Faktur',
      },
      {
        accessorKey: 'saleDate',
        header: 'Tanggal',
        cell: ({ row }) => new Date(row.original.saleDate).toLocaleDateString('id-ID'),
      },
      {
        accessorKey: 'customerName',
        header: 'Pelanggan',
      },
      {
        accessorKey: 'salesmanName',
        header: 'Salesman',
      },
      {
        accessorKey: 'paymentType',
        header: 'Pembayaran',
      },
      {
        accessorKey: 'total',
        header: 'Total',
        cell: ({ row }) => 'Rp ' + Number(row.original.total).toLocaleString('id-ID'),
      },
    ];

    if (isAdmin) {
      cols.push({
        accessorKey: 'profit',
        header: 'Laba',
        cell: ({ row }) => {
          const profit = row.original.profit ?? 0;
          return 'Rp ' + Number(profit).toLocaleString('id-ID');
        },
      });
    }

    return cols;
  }, [isAdmin]);

  // Select appropriate columns and fetch function
  const columns = (groupBy === 'daily' ? dailyColumns : groupBy === 'detailed' ? detailedColumns : summaryColumns) as ColumnDef<any, unknown>[];

  const fetchFn = useMemo(() => {
    const serviceMap = {
      customer: reportsService.salesByCustomer,
      product: reportsService.salesByProduct,
      operator: reportsService.salesByOperator,
      salesman: reportsService.salesBySalesman,
      category: reportsService.salesByCategory,
      daily: reportsService.salesDailySummary,
      detailed: reportsService.salesDetailed,
    };
    return serviceMap[groupBy];
  }, [groupBy]);

  const grandTotalFn = (data: any[]) => {
    const total = data.reduce((sum, r) => sum + Number(r.total), 0);
    const result: Record<string, number> = { 'Total': total };

    if (isAdmin && data.length > 0 && 'profit' in data[0]) {
      const profit = data.reduce((sum, r) => {
        const p = (r as SalesReportRow | DailySummaryRow | SalesDetailRow).profit ?? 0;
        return sum + Number(p);
      }, 0);
      result['Laba'] = profit;
    }

    return result;
  };

  const filters = (
    <div className="space-y-1">
      <Label className="text-xs text-muted-foreground">Kelompokkan Berdasarkan</Label>
      <RadioGroup value={groupBy} onValueChange={(v) => setGroupBy(v as GroupByOption)} className="flex flex-wrap gap-3">
        <div className="flex items-center space-x-1.5">
          <RadioGroupItem value="customer" id="customer" />
          <Label htmlFor="customer" className="cursor-pointer text-sm font-normal">
            Per Pelanggan
          </Label>
        </div>
        <div className="flex items-center space-x-1.5">
          <RadioGroupItem value="product" id="product" />
          <Label htmlFor="product" className="cursor-pointer text-sm font-normal">
            Per Barang
          </Label>
        </div>
        <div className="flex items-center space-x-1.5">
          <RadioGroupItem value="operator" id="operator" />
          <Label htmlFor="operator" className="cursor-pointer text-sm font-normal">
            Per Operator
          </Label>
        </div>
        <div className="flex items-center space-x-1.5">
          <RadioGroupItem value="salesman" id="salesman" />
          <Label htmlFor="salesman" className="cursor-pointer text-sm font-normal">
            Per Salesman
          </Label>
        </div>
        <div className="flex items-center space-x-1.5">
          <RadioGroupItem value="category" id="category" />
          <Label htmlFor="category" className="cursor-pointer text-sm font-normal">
            Per Kategori
          </Label>
        </div>
        <div className="flex items-center space-x-1.5">
          <RadioGroupItem value="daily" id="daily" />
          <Label htmlFor="daily" className="cursor-pointer text-sm font-normal">
            Ringkasan Harian
          </Label>
        </div>
        <div className="flex items-center space-x-1.5">
          <RadioGroupItem value="detailed" id="detailed" />
          <Label htmlFor="detailed" className="cursor-pointer text-sm font-normal">
            Detail
          </Label>
        </div>
      </RadioGroup>
    </div>
  );

  return (
    <ReportPage
      title="Laporan Penjualan"
      columns={columns}
      fetchFn={fetchFn}
      filters={filters}
      grandTotal={grandTotalFn}
    />
  );
}
