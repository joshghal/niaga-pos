'use client';

import { useMemo } from 'react';
import { type ColumnDef } from '@tanstack/react-table';
import { ReportPage } from '@/components/shared/report-page';
import { reportsService, type TaxPkpRow } from '@/services/reports.service';

const fmt = (v: number) => 'Rp ' + Number(v).toLocaleString('id-ID');

export default function TaxPkpPage() {
  const columns: ColumnDef<TaxPkpRow, unknown>[] = useMemo(
    () => [
      { accessorKey: 'invoiceNumber', header: 'No. Faktur' },
      {
        accessorKey: 'saleDate',
        header: 'Tanggal',
        cell: ({ row }) => new Date(row.original.saleDate).toLocaleDateString('id-ID'),
      },
      { accessorKey: 'customerCode', header: 'Kode Pelanggan' },
      { accessorKey: 'customerName', header: 'Nama Pelanggan' },
      { accessorKey: 'productCode', header: 'Kode Barang' },
      { accessorKey: 'productName', header: 'Nama Barang' },
      {
        accessorKey: 'qty',
        header: 'Qty',
        cell: ({ row }) => row.original.qty.toLocaleString('id-ID'),
      },
      {
        accessorKey: 'dpp',
        header: 'DPP',
        cell: ({ row }) => fmt(row.original.dpp),
      },
      {
        accessorKey: 'ppn',
        header: 'PPN',
        cell: ({ row }) => fmt(row.original.ppn),
      },
      {
        accessorKey: 'total',
        header: 'Total',
        cell: ({ row }) => fmt(row.original.total),
      },
    ],
    [],
  );

  return (
    <ReportPage<TaxPkpRow>
      title="Laporan PKP (Pajak)"
      columns={columns}
      fetchFn={({ from, to, token }) => reportsService.taxPkp({ from, to, token })}
      grandTotal={(data) => ({
        'Total DPP': data.reduce((s, r) => s + Number(r.dpp), 0),
        'Total PPN': data.reduce((s, r) => s + Number(r.ppn), 0),
        'Grand Total': data.reduce((s, r) => s + Number(r.total), 0),
      })}
    />
  );
}
