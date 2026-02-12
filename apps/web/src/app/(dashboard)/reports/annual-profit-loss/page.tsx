'use client';

import { useState, useCallback } from 'react';
import { Search, Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuthStore } from '@/hooks/use-auth';
import { reportsService, type AnnualProfitLossRow } from '@/services/reports.service';

const fmt = (v: number) => 'Rp ' + Number(v).toLocaleString('id-ID');

const monthNames = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

export default function AnnualProfitLossPage() {
  const accessToken = useAuthStore((s) => s.accessToken);
  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState(currentYear);
  const [data, setData] = useState<AnnualProfitLossRow[]>([]);
  const [loading, setLoading] = useState(false);

  const handleSearch = useCallback(async () => {
    if (!accessToken) return;
    setLoading(true);
    try {
      const result = await reportsService.annualProfitLoss({ year, token: accessToken });
      setData(result);
    } catch {
      setData([]);
    } finally {
      setLoading(false);
    }
  }, [accessToken, year]);

  const totals = data.reduce(
    (acc, r) => ({
      sales: acc.sales + Number(r.sales),
      purchases: acc.purchases + Number(r.purchases),
      expenses: acc.expenses + Number(r.expenses),
      grossProfit: acc.grossProfit + Number(r.grossProfit),
      netProfit: acc.netProfit + Number(r.netProfit),
    }),
    { sales: 0, purchases: 0, expenses: 0, grossProfit: 0, netProfit: 0 },
  );

  const handleExport = () => {
    if (data.length === 0) return;
    const headers = ['Bulan', 'Penjualan', 'Pembelian', 'Biaya', 'Laba Kotor', 'Laba Bersih'];
    const rows = data.map((r) =>
      [monthNames[(r.month || 1) - 1], r.sales, r.purchases, r.expenses, r.grossProfit, r.netProfit].join(','),
    );
    rows.push(['TOTAL', totals.sales, totals.purchases, totals.expenses, totals.grossProfit, totals.netProfit].join(','));
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Laba_Rugi_${year}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex h-full flex-col gap-3">
      <h1 className="text-xl font-bold">Laba Rugi Tahunan</h1>

      <div className="flex flex-wrap items-end gap-3 rounded-md border bg-muted/30 px-3 py-2">
        <div className="space-y-1">
          <Label className="text-xs text-muted-foreground">Tahun</Label>
          <Input
            type="number"
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            min={2020}
            max={2030}
            className="h-8 w-24"
            data-testid="year-picker"
          />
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
              <th className="px-3 py-2 text-left font-medium">Bulan</th>
              <th className="px-3 py-2 text-right font-medium">Penjualan</th>
              <th className="px-3 py-2 text-right font-medium">Pembelian</th>
              <th className="px-3 py-2 text-right font-medium">Biaya</th>
              <th className="px-3 py-2 text-right font-medium">Laba Kotor</th>
              <th className="px-3 py-2 text-right font-medium">Laba Bersih</th>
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
              <>
                {data.map((row) => (
                  <tr key={row.month} className="border-b hover:bg-muted/30">
                    <td className="px-3 py-1.5">{monthNames[(row.month || 1) - 1]}</td>
                    <td className="px-3 py-1.5 text-right font-mono">{fmt(row.sales)}</td>
                    <td className="px-3 py-1.5 text-right font-mono">{fmt(row.purchases)}</td>
                    <td className="px-3 py-1.5 text-right font-mono">{fmt(row.expenses)}</td>
                    <td className="px-3 py-1.5 text-right font-mono">{fmt(row.grossProfit)}</td>
                    <td className="px-3 py-1.5 text-right font-mono">{fmt(row.netProfit)}</td>
                  </tr>
                ))}
                <tr className="border-t-2 bg-muted/50 font-semibold">
                  <td className="px-3 py-2">TOTAL</td>
                  <td className="px-3 py-2 text-right font-mono">{fmt(totals.sales)}</td>
                  <td className="px-3 py-2 text-right font-mono">{fmt(totals.purchases)}</td>
                  <td className="px-3 py-2 text-right font-mono">{fmt(totals.expenses)}</td>
                  <td className="px-3 py-2 text-right font-mono">{fmt(totals.grossProfit)}</td>
                  <td className="px-3 py-2 text-right font-mono">{fmt(totals.netProfit)}</td>
                </tr>
              </>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
