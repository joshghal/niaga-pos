'use client';

import { useMemo } from 'react';
import { type ColumnDef } from '@tanstack/react-table';
import { ReportPage } from '@/components/shared/report-page';
import { reportsService, type VoidedInvoiceRow } from '@/services/reports.service';

const fmt = (v: number) => 'Rp ' + Number(v).toLocaleString('id-ID');

export default function VoidedInvoicesPage() {
  const columns: ColumnDef<VoidedInvoiceRow, unknown>[] = useMemo(
    () => [
      { accessorKey: 'cancellationNo', header: 'No. Pembatalan' },
      { accessorKey: 'invoiceNumber', header: 'No. Faktur' },
      { accessorKey: 'customerName', header: 'Pelanggan' },
      {
        accessorKey: 'saleDate',
        header: 'Tgl Jual',
        cell: ({ row }) => new Date(row.original.saleDate).toLocaleDateString('id-ID'),
      },
      {
        accessorKey: 'total',
        header: 'Total',
        cell: ({ row }) => fmt(row.original.total),
      },
      { accessorKey: 'reason', header: 'Alasan' },
      { accessorKey: 'operator', header: 'Operator' },
      {
        accessorKey: 'cancelledAt',
        header: 'Tgl Batal',
        cell: ({ row }) => new Date(row.original.cancelledAt).toLocaleDateString('id-ID'),
      },
    ],
    [],
  );

  return (
    <ReportPage
      title="Laporan Faktur Batal (Voided)"
      columns={columns}
      fetchFn={({ from, to, token }) => reportsService.voidedInvoices({ from, to, token })}
      grandTotal={(data) => ({
        'Total Faktur': data.length,
        'Total Nilai': data.reduce((s, r) => s + Number(r.total), 0),
      })}
    />
  );
}
