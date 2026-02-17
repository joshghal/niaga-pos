'use client';

import { useState, useCallback } from 'react';
import { Search, Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuthStore } from '@/hooks/use-auth';
import { getServerToday } from '@/lib/server-time';
import { reportsService, type CustomerProductRow } from '@/services/reports.service';

const fmt = (v: number) => 'Rp ' + Number(v).toLocaleString('id-ID');

export default function CustomerProductPage() {
  const accessToken = useAuthStore((s) => s.accessToken);

  const today = getServerToday();
  const firstOfMonth = today.slice(0, 8) + '01';

  const [dateFrom, setDateFrom] = useState(firstOfMonth);
  const [dateTo, setDateTo] = useState(today);
  const [data, setData] = useState<CustomerProductRow[]>([]);
  const [loading, setLoading] = useState(false);

  const handleSearch = useCallback(async () => {
    if (!accessToken) return;
    setLoading(true);
    try {
      const result = await reportsService.customerProduct({ from: dateFrom, to: dateTo, token: accessToken });
      setData(result);
    } catch {
      setData([]);
    } finally {
      setLoading(false);
    }
  }, [accessToken, dateFrom, dateTo]);

  const handleExport = () => {
    if (data.length === 0) return;
    const headers = ['Kode Pelanggan', 'Nama Pelanggan', 'Kode Barang', 'Nama Barang', 'Total Qty', 'Total Penjualan'];
    const rows = data.map((r) =>
      [r.customerCode, r.customerName, r.productCode, r.productName, r.totalQty, r.totalSales].join(','),
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'Pelanggan_Produk.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex h-full flex-col gap-3">
      <h1 className="text-xl font-bold">Laporan Pelanggan x Produk</h1>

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
        <Button size="sm" onClick={handleSearch} disabled={loading} className="gap-1.5">
          <Search className="h-3.5 w-3.5" />
          {loading ? 'Mencari...' : 'Tampilkan'}
        </Button>
        <div className="flex-1" />
        <Button variant="outline" size="sm" onClick={handleExport} disabled={data.length === 0} className="gap-1.5 text-xs" data-testid="export-csv-btn">
          <Download className="h-3.5 w-3.5" />
          Export
        </Button>
      </div>

      <div className="flex-1 min-h-0 overflow-auto">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="border-b bg-muted/50">
              <th className="px-3 py-2 text-left font-medium">Kode Pelanggan</th>
              <th className="px-3 py-2 text-left font-medium">Nama Pelanggan</th>
              <th className="px-3 py-2 text-left font-medium">Kode Barang</th>
              <th className="px-3 py-2 text-left font-medium">Nama Barang</th>
              <th className="px-3 py-2 text-right font-medium">Total Qty</th>
              <th className="px-3 py-2 text-right font-medium">Total Penjualan</th>
            </tr>
          </thead>
          <tbody>
            {data.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-3 py-8 text-center text-muted-foreground">
                  {loading ? 'Memuat...' : 'Tidak ada data'}
                </td>
              </tr>
            ) : (
              data.map((row, idx) => (
                <tr key={idx} className="border-b hover:bg-muted/30">
                  <td className="px-3 py-1.5">{row.customerCode}</td>
                  <td className="px-3 py-1.5">{row.customerName}</td>
                  <td className="px-3 py-1.5">{row.productCode}</td>
                  <td className="px-3 py-1.5">{row.productName}</td>
                  <td className="px-3 py-1.5 text-right font-mono">{row.totalQty.toLocaleString('id-ID')}</td>
                  <td className="px-3 py-1.5 text-right font-mono">{fmt(row.totalSales)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {data.length > 0 && (
        <div className="flex items-center justify-end gap-4 rounded-md border bg-muted/50 px-4 py-2 font-mono text-sm font-semibold">
          <div className="flex items-center gap-2">
            <span className="text-muted-foreground">Total Qty:</span>
            <span>{data.reduce((s, r) => s + Number(r.totalQty), 0).toLocaleString('id-ID')}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-muted-foreground">Total Penjualan:</span>
            <span>{fmt(data.reduce((s, r) => s + Number(r.totalSales), 0))}</span>
          </div>
        </div>
      )}
    </div>
  );
}
