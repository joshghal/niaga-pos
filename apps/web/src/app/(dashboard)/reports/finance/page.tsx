'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { type ColumnDef } from '@tanstack/react-table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ReportPage } from '@/components/shared/report-page';
import { useHotkeys } from '@/hooks/use-hotkeys';
import { reportsService, type CollectionRow, type CashierSettlementRow } from '@/services/reports.service';

type TabType = 'collections' | 'settlement';

export default function FinanceReportPage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<TabType>('collections');

  useHotkeys({
    f7: () => window.print(),
    escape: () => router.back(),
  });

  const collectionColumns: ColumnDef<CollectionRow>[] = [
    {
      accessorKey: 'invoiceNumber',
      header: 'No Faktur',
    },
    {
      accessorKey: 'saleDate',
      header: 'Tgl Jual',
      cell: ({ row }) => new Date(row.original.saleDate).toLocaleDateString('id-ID'),
    },
    {
      accessorKey: 'dueDate',
      header: 'Jatuh Tempo',
      cell: ({ row }) => new Date(row.original.dueDate).toLocaleDateString('id-ID'),
    },
    {
      accessorKey: 'customerName',
      header: 'Pelanggan',
    },
    {
      accessorKey: 'total',
      header: 'Total',
      cell: ({ row }) => 'Rp ' + Number(row.original.total).toLocaleString('id-ID'),
    },
    {
      accessorKey: 'paid',
      header: 'Terbayar',
      cell: ({ row }) => 'Rp ' + Number(row.original.paid).toLocaleString('id-ID'),
    },
    {
      accessorKey: 'remaining',
      header: 'Sisa',
      cell: ({ row }) => 'Rp ' + Number(row.original.remaining).toLocaleString('id-ID'),
    },
  ];

  const settlementColumns: ColumnDef<CashierSettlementRow>[] = [
    {
      accessorKey: 'operatorName',
      header: 'Operator',
    },
    {
      accessorKey: 'totalSales',
      header: 'Total Penjualan',
      cell: ({ row }) => 'Rp ' + Number(row.original.totalSales).toLocaleString('id-ID'),
    },
    {
      accessorKey: 'totalDeposits',
      header: 'Total Setoran',
      cell: ({ row }) => 'Rp ' + Number(row.original.totalDeposits).toLocaleString('id-ID'),
    },
    {
      accessorKey: 'totalCash',
      header: 'Total Kas',
      cell: ({ row }) => 'Rp ' + Number(row.original.totalCash).toLocaleString('id-ID'),
    },
  ];

  const collectionGrandTotal = (data: CollectionRow[]) => {
    const total = data.reduce((sum, r) => sum + Number(r.total), 0);
    const paid = data.reduce((sum, r) => sum + Number(r.paid), 0);
    const remaining = data.reduce((sum, r) => sum + Number(r.remaining), 0);
    return {
      'Total': total,
      'Terbayar': paid,
      'Sisa': remaining,
    };
  };

  const settlementGrandTotal = (data: CashierSettlementRow[]) => {
    const totalSales = data.reduce((sum, r) => sum + Number(r.totalSales), 0);
    const totalDeposits = data.reduce((sum, r) => sum + Number(r.totalDeposits), 0);
    const totalCash = data.reduce((sum, r) => sum + Number(r.totalCash), 0);
    return {
      'Total Penjualan': totalSales,
      'Total Setoran': totalDeposits,
      'Total Kas': totalCash,
    };
  };

  return (
    <div className="flex h-full flex-col gap-3">
      <h1 className="text-xl font-bold">Laporan Keuangan</h1>

      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as TabType)} className="flex flex-col flex-1 min-h-0">
        <TabsList className="w-fit">
          <TabsTrigger value="collections">Penagihan</TabsTrigger>
          <TabsTrigger value="settlement">Setoran Kasir</TabsTrigger>
        </TabsList>

        <TabsContent value="collections" className="flex-1 min-h-0 mt-3">
          <ReportPage
            title=""
            columns={collectionColumns}
            fetchFn={reportsService.collections}
            grandTotal={collectionGrandTotal}
          />
        </TabsContent>

        <TabsContent value="settlement" className="flex-1 min-h-0 mt-3">
          <ReportPage
            title=""
            columns={settlementColumns}
            fetchFn={reportsService.cashierSettlement}
            grandTotal={settlementGrandTotal}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
