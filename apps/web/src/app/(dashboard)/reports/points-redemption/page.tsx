'use client';

import { type ColumnDef } from '@tanstack/react-table';
import { ReportPage } from '@/components/shared/report-page';
import { apiClient } from '@/lib/api-client';

interface PointsRedemptionRecord {
  date: string;
  customerName: string;
  pointsUsed: number;
  description: string;
}

const columns: ColumnDef<PointsRedemptionRecord>[] = [
  {
    accessorKey: 'date',
    header: 'Tanggal',
    cell: ({ row }) => new Date(row.original.date).toLocaleDateString('id-ID'),
  },
  {
    accessorKey: 'customerName',
    header: 'Pelanggan',
  },
  {
    accessorKey: 'pointsUsed',
    header: 'Poin Digunakan',
    cell: ({ row }) => row.original.pointsUsed.toLocaleString('id-ID'),
  },
  {
    accessorKey: 'description',
    header: 'Keterangan',
  },
];

async function fetchRedemptions(params: { from: string; to: string; token: string }): Promise<PointsRedemptionRecord[]> {
  try {
    // TODO: Replace with actual endpoint when backend implements it
    // const res = await apiClient.get<{ data: PointsRedemptionRecord[] }>(`/loyalty/redemptions?from=${params.from}&to=${params.to}`, { token: params.token });
    // return res.data;
    return [];
  } catch {
    return [];
  }
}

export default function PointsRedemptionReportPage() {
  return (
    <ReportPage<PointsRedemptionRecord>
      title="Riwayat Penukaran Poin"
      columns={columns}
      fetchFn={fetchRedemptions}
      grandTotal={(data) => ({
        'Total Poin': data.reduce((sum, r) => sum + r.pointsUsed, 0),
      })}
    />
  );
}
