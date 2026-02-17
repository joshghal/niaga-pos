'use client';

import { useState, useCallback, useMemo } from 'react';
import { Search, Download } from 'lucide-react';
import { type ColumnDef } from '@tanstack/react-table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuthStore } from '@/hooks/use-auth';
import { getServerToday } from '@/lib/server-time';
import { reportsService } from '@/services/reports.service';
import { DataTable } from '@/components/shared/data-table';

type ViewMode = 'summary' | 'detail' | 'by-product';

const fmt = (v: number) => 'Rp ' + Number(v).toLocaleString('id-ID');

const summaryColumns: ColumnDef<any, unknown>[] = [
  { accessorKey: 'transferNumber', header: 'No. Transfer' },
  {
    accessorKey: 'transferDate',
    header: 'Tanggal',
    cell: ({ row }) => new Date(row.original.transferDate).toLocaleDateString('id-ID'),
  },
  { accessorKey: 'destination', header: 'Tujuan' },
  {
    accessorKey: 'totalValue',
    header: 'Nilai',
    cell: ({ row }) => fmt(row.original.totalValue),
  },
  {
    accessorKey: 'totalItems',
    header: 'Jumlah Item',
    cell: ({ row }) => Number(row.original.totalItems).toLocaleString('id-ID'),
  },
];

const detailColumns: ColumnDef<any, unknown>[] = [
  { accessorKey: 'transferNumber', header: 'No. Transfer' },
  { accessorKey: 'productCode', header: 'Kode Barang' },
  { accessorKey: 'productName', header: 'Nama Barang' },
  {
    accessorKey: 'quantity',
    header: 'Qty',
    cell: ({ row }) => Number(row.original.quantity).toLocaleString('id-ID'),
  },
  {
    accessorKey: 'purchasePrice',
    header: 'Harga Beli',
    cell: ({ row }) => fmt(row.original.purchasePrice),
  },
  {
    accessorKey: 'sellPrice',
    header: 'Harga Jual',
    cell: ({ row }) => fmt(row.original.sellPrice),
  },
];

const byProductColumns: ColumnDef<any, unknown>[] = [
  { accessorKey: 'productCode', header: 'Kode Barang' },
  { accessorKey: 'productName', header: 'Nama Barang' },
  {
    accessorKey: 'totalQty',
    header: 'Total Qty',
    cell: ({ row }) => Number(row.original.totalQty).toLocaleString('id-ID'),
  },
  {
    accessorKey: 'totalValue',
    header: 'Total Nilai',
    cell: ({ row }) => fmt(row.original.totalValue),
  },
];

const viewLabels: Record<ViewMode, string> = {
  summary: 'Ringkasan',
  detail: 'Detail',
  'by-product': 'Per Produk',
};

export default function StockTransfersPage() {
  const accessToken = useAuthStore((s) => s.accessToken);

  const today = getServerToday();
  const firstOfMonth = today.slice(0, 8) + '01';

  const [dateFrom, setDateFrom] = useState(firstOfMonth);
  const [dateTo, setDateTo] = useState(today);
  const [viewMode, setViewMode] = useState<ViewMode>('summary');
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const handleSearch = useCallback(async () => {
    if (!accessToken) return;
    setLoading(true);
    try {
      const result = await reportsService.stockTransfers({
        from: dateFrom,
        to: dateTo,
        view: viewMode,
        token: accessToken,
      });
      setData(result);
    } catch {
      setData([]);
    } finally {
      setLoading(false);
    }
  }, [accessToken, dateFrom, dateTo, viewMode]);

  const activeColumns = useMemo(() => {
    if (viewMode === 'detail') return detailColumns;
    if (viewMode === 'by-product') return byProductColumns;
    return summaryColumns;
  }, [viewMode]);

  return (
    <div className="flex h-full flex-col gap-3">
      <h1 className="text-xl font-bold">Laporan Transfer Stok</h1>

      <div className="flex flex-wrap items-end gap-3 rounded-md border bg-muted/30 px-3 py-2">
        <div className="flex items-center gap-2">
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Dari Tanggal</Label>
            <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="h-8 w-36" />
          </div>
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Sampai</Label>
            <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="h-8 w-36" />
          </div>
        </div>

        <div className="flex gap-1">
          {(['summary', 'detail', 'by-product'] as ViewMode[]).map((mode) => (
            <Button
              key={mode}
              variant={viewMode === mode ? 'default' : 'outline'}
              size="sm"
              onClick={() => setViewMode(mode)}
              data-testid={`view-${mode}`}
            >
              {viewLabels[mode]}
            </Button>
          ))}
        </div>

        <Button size="sm" onClick={handleSearch} disabled={loading} className="gap-1.5">
          <Search className="h-3.5 w-3.5" />
          {loading ? 'Mencari...' : 'Tampilkan'}
        </Button>
        <div className="flex-1" />
        <Button variant="outline" size="sm" disabled={data.length === 0} className="gap-1.5 text-xs" data-testid="export-csv-btn">
          <Download className="h-3.5 w-3.5" />
          Export
        </Button>
      </div>

      <div className="flex-1 min-h-0">
        <DataTable data={data} columns={activeColumns} loading={loading} compact className="h-full" />
      </div>
    </div>
  );
}
