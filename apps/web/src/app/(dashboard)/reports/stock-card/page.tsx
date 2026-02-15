'use client';

import { useState, useMemo, useCallback } from 'react';
import { type ColumnDef } from '@tanstack/react-table';
import { Label } from '@/components/ui/label';
import { ReportPage } from '@/components/shared/report-page';
import { ComboboxSearch } from '@/components/shared/combobox-search';
import { reportsService, type StockCardRow } from '@/services/reports.service';
import { productsService } from '@/services/products.service';
import { useAuthStore } from '@/hooks/use-auth';

export default function StockCardPage() {
  const accessToken = useAuthStore((s) => s.accessToken);
  const [productId, setProductId] = useState('');

  const columns: ColumnDef<StockCardRow, unknown>[] = useMemo(
    () => [
      {
        accessorKey: 'date',
        header: 'Tanggal',
        cell: ({ row }) => new Date(row.original.date).toLocaleDateString('id-ID'),
      },
      { accessorKey: 'type', header: 'Tipe' },
      { accessorKey: 'reference', header: 'Referensi' },
      {
        accessorKey: 'qtyIn',
        header: 'Masuk',
        cell: ({ row }) => row.original.qtyIn.toLocaleString('id-ID'),
      },
      {
        accessorKey: 'qtyOut',
        header: 'Keluar',
        cell: ({ row }) => row.original.qtyOut.toLocaleString('id-ID'),
      },
      {
        accessorKey: 'balance',
        header: 'Saldo',
        cell: ({ row }) => row.original.balance.toLocaleString('id-ID'),
      },
    ],
    [],
  );

  const fetchProducts = useCallback(
    async (search: string) => {
      if (!accessToken) return [];
      const res = await productsService.getProducts({ search, limit: 20 }, accessToken);
      return (res?.data ?? []).map((p) => ({ value: p.id, label: `${p.code} - ${p.name}` }));
    },
    [accessToken],
  );

  const fetchFn = useCallback(
    async (params: { from: string; to: string; token: string }) => {
      if (!productId) return [];
      return reportsService.stockCard({
        productId,
        startDate: params.from,
        endDate: params.to,
        token: params.token,
      });
    },
    [productId],
  );

  const filters = (
    <div className="space-y-1 w-64">
      <Label className="text-xs text-muted-foreground">Barang</Label>
      <ComboboxSearch
        placeholder="Pilih Barang"
        fetchFn={fetchProducts}
        onChange={setProductId}
        value={productId}
      />
    </div>
  );

  return (
    <ReportPage
      title="Kartu Stok"
      columns={columns}
      fetchFn={fetchFn}
      filters={filters}
    />
  );
}
