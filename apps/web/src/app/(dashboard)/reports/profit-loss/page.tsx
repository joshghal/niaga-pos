'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { type ColumnDef } from '@tanstack/react-table';
import { ReportPage } from '@/components/shared/report-page';
import { reportsService, type ProfitLossRow } from '@/services/reports.service';
import { useAuthStore } from '@/hooks/use-auth';

export default function ProfitLossReportPage() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const isAdmin = user?.role === 'admin' || user?.role === 'super_admin';

  useEffect(() => {
    if (!isAdmin) {
      router.replace('/');
    }
  }, [isAdmin, router]);

  const columns: ColumnDef<ProfitLossRow>[] = [
    {
      accessorKey: 'category',
      header: 'Kelompok',
    },
    {
      accessorKey: 'amount',
      header: 'Jumlah',
      cell: ({ row }) => 'Rp ' + Number(row.original.amount).toLocaleString('id-ID'),
    },
  ];

  const grandTotalFn = (data: ProfitLossRow[]) => {
    const netProfit = data.reduce((sum, r) => sum + Number(r.amount), 0);
    return { 'Laba/Rugi Bersih': netProfit };
  };

  if (!isAdmin) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-destructive">Akses Ditolak</h1>
          <p className="text-muted-foreground mt-2">Hanya admin yang dapat mengakses laporan ini.</p>
        </div>
      </div>
    );
  }

  return (
    <ReportPage
      title="Laporan Laba Rugi"
      columns={columns}
      fetchFn={reportsService.profitLoss}
      grandTotal={grandTotalFn}
    />
  );
}
