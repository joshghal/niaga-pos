'use client';

import { type ColumnDef } from '@tanstack/react-table';
import { ReportPage } from '@/components/shared/report-page';
import { apiClient } from '@/lib/api-client';

interface DepositRecord {
  receiptNumber: string;
  depositDate: string;
  customerName: string;
  creditAmount: number;
  debitAmount: number;
  source: string;
  operator: string;
}

const columns: ColumnDef<DepositRecord>[] = [
  {
    accessorKey: 'depositDate',
    header: 'Tanggal',
    cell: ({ row }) => new Date(row.original.depositDate).toLocaleDateString('id-ID'),
  },
  {
    accessorKey: 'receiptNumber',
    header: 'No Kwitansi',
  },
  {
    accessorKey: 'customerName',
    header: 'Pelanggan',
  },
  {
    accessorKey: 'creditAmount',
    header: 'Kredit',
    cell: ({ row }) => row.original.creditAmount.toLocaleString('id-ID'),
  },
  {
    accessorKey: 'debitAmount',
    header: 'Debit',
    cell: ({ row }) => row.original.debitAmount.toLocaleString('id-ID'),
  },
  {
    accessorKey: 'source',
    header: 'Sumber',
  },
  {
    accessorKey: 'operator',
    header: 'Operator',
  },
];

async function fetchDeposits(params: { from: string; to: string; token: string }): Promise<DepositRecord[]> {
  try {
    // TODO: Replace with actual endpoint when backend implements it
    // const res = await apiClient.get<{ data: DepositRecord[] }>(`/finance/deposits?from=${params.from}&to=${params.to}`, { token: params.token });
    // return res.data;
    return [];
  } catch {
    return [];
  }
}

export default function DepositsReportPage() {
  return (
    <ReportPage<DepositRecord>
      title="Riwayat Deposit Pelanggan"
      columns={columns}
      fetchFn={fetchDeposits}
      grandTotal={(data) => ({
        'Total Kredit': data.reduce((sum, r) => sum + r.creditAmount, 0),
        'Total Debit': data.reduce((sum, r) => sum + r.debitAmount, 0),
      })}
    />
  );
}
