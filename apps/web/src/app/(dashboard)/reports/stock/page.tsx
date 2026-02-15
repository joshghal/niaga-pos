'use client';

import { useState } from 'react';
import { type ColumnDef } from '@tanstack/react-table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ReportPage } from '@/components/shared/report-page';
import { useHotkeys } from '@/hooks/use-hotkeys';
import { reportsService, type StockValuationRow, type AdjustmentReportRow } from '@/services/reports.service';

type TabType = 'valuation' | 'adjustments';

export default function StockReportPage() {
  const [activeTab, setActiveTab] = useState<TabType>('valuation');

  useHotkeys({
    f7: () => window.print(),
  });

  const valuationColumns: ColumnDef<StockValuationRow>[] = [
    {
      accessorKey: 'productCode',
      header: 'Kode',
    },
    {
      accessorKey: 'productName',
      header: 'Nama',
    },
    {
      accessorKey: 'unit',
      header: 'Satuan',
    },
    {
      accessorKey: 'stockActual',
      header: 'Stok',
      cell: ({ row }) => Number(row.original.stockActual).toLocaleString('id-ID'),
    },
    {
      accessorKey: 'avgCost',
      header: 'Biaya Rata-rata',
      cell: ({ row }) => {
        const stock = Number(row.original.stockActual);
        const value = Number(row.original.stockValue);
        const avg = stock > 0 ? value / stock : 0;
        return 'Rp ' + Math.round(avg).toLocaleString('id-ID');
      },
    },
    {
      accessorKey: 'stockValue',
      header: 'Nilai Total',
      cell: ({ row }) => 'Rp ' + Number(row.original.stockValue).toLocaleString('id-ID'),
    },
  ];

  const adjustmentColumns: ColumnDef<AdjustmentReportRow>[] = [
    {
      accessorKey: 'adjustmentDate',
      header: 'Tanggal',
      cell: ({ row }) => new Date(row.original.adjustmentDate).toLocaleDateString('id-ID'),
    },
    {
      accessorKey: 'productCode',
      header: 'Kode',
    },
    {
      accessorKey: 'productName',
      header: 'Nama',
    },
    {
      accessorKey: 'quantity',
      header: 'Qty',
      cell: ({ row }) => Number(row.original.quantity).toLocaleString('id-ID'),
    },
    {
      accessorKey: 'reason',
      header: 'Alasan',
    },
    {
      accessorKey: 'operatorName',
      header: 'Operator',
    },
  ];

  const valuationGrandTotal = (data: StockValuationRow[]) => {
    const total = data.reduce((sum, r) => sum + Number(r.stockValue), 0);
    return { 'Nilai Total': total };
  };

  return (
    <div className="flex h-full flex-col gap-3">
      <h1 className="text-xl font-bold">Laporan Stok</h1>

      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as TabType)} className="flex flex-col flex-1 min-h-0">
        <TabsList className="w-fit">
          <TabsTrigger value="valuation">Valuasi Stok</TabsTrigger>
          <TabsTrigger value="adjustments">Penyesuaian</TabsTrigger>
        </TabsList>

        <TabsContent value="valuation" className="flex-1 min-h-0 mt-3">
          <ReportPage
            title=""
            columns={valuationColumns}
            fetchFn={reportsService.stockValuation}
            grandTotal={valuationGrandTotal}
          />
        </TabsContent>

        <TabsContent value="adjustments" className="flex-1 min-h-0 mt-3">
          <ReportPage
            title=""
            columns={adjustmentColumns}
            fetchFn={reportsService.adjustments}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
