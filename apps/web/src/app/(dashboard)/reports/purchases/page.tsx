'use client';

import { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { type ColumnDef } from '@tanstack/react-table';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';
import { ReportPage } from '@/components/shared/report-page';
import { useHotkeys } from '@/hooks/use-hotkeys';
import { reportsService, type PurchaseReportRow, type PurchaseDetailRow } from '@/services/reports.service';

type GroupByOption = 'supplier' | 'product' | 'detailed';

export default function PurchasesReportPage() {
  const router = useRouter();
  const [groupBy, setGroupBy] = useState<GroupByOption>('supplier');

  useHotkeys({
    f7: () => window.print(),
    escape: () => router.back(),
  });

  // Summary columns (supplier/product)
  const summaryColumns: ColumnDef<PurchaseReportRow>[] = useMemo(() => {
    const labelMap: Record<GroupByOption, string> = {
      supplier: 'Supplier',
      product: 'Barang',
      detailed: 'Detail',
    };

    return [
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
  }, [groupBy]);

  // Detailed columns
  const detailedColumns: ColumnDef<PurchaseDetailRow>[] = [
    {
      accessorKey: 'invoiceNumber',
      header: 'No Faktur',
    },
    {
      accessorKey: 'purchaseDate',
      header: 'Tanggal',
      cell: ({ row }) => new Date(row.original.purchaseDate).toLocaleDateString('id-ID'),
    },
    {
      accessorKey: 'supplierName',
      header: 'Supplier',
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

  const columns = (groupBy === 'detailed' ? detailedColumns : summaryColumns) as ColumnDef<any, unknown>[];

  const fetchFn = useMemo(() => {
    const serviceMap = {
      supplier: reportsService.purchasesBySupplier,
      product: reportsService.purchasesByProduct,
      detailed: reportsService.purchasesDetailed,
    };
    return serviceMap[groupBy];
  }, [groupBy]);

  const grandTotalFn = (data: any[]) => {
    const total = data.reduce((sum, r) => sum + Number(r.total), 0);
    return { 'Total': total };
  };

  const filters = (
    <div className="space-y-1">
      <Label className="text-xs text-muted-foreground">Kelompokkan Berdasarkan</Label>
      <RadioGroup value={groupBy} onValueChange={(v) => setGroupBy(v as GroupByOption)} className="flex flex-wrap gap-3">
        <div className="flex items-center space-x-1.5">
          <RadioGroupItem value="supplier" id="supplier" />
          <Label htmlFor="supplier" className="cursor-pointer text-sm font-normal">
            Per Supplier
          </Label>
        </div>
        <div className="flex items-center space-x-1.5">
          <RadioGroupItem value="product" id="product" />
          <Label htmlFor="product" className="cursor-pointer text-sm font-normal">
            Per Barang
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
      title="Laporan Pembelian"
      columns={columns}
      fetchFn={fetchFn}
      filters={filters}
      grandTotal={grandTotalFn}
    />
  );
}
