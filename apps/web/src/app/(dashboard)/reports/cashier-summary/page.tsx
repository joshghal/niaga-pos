'use client';

import { useState, useCallback } from 'react';
import { Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuthStore } from '@/hooks/use-auth';
import { getServerToday } from '@/lib/server-time';
import { reportsService, type CashierSummaryData } from '@/services/reports.service';

const fmt = (v: number) => 'Rp ' + Number(v).toLocaleString('id-ID');

const defaultSummary: CashierSummaryData = {
  salesTotal: 0,
  returnsTotal: 0,
  expensesTotal: 0,
  depositsReceived: 0,
  expectedCash: 0,
  difference: 0,
};

export default function CashierSummaryPage() {
  const accessToken = useAuthStore((s) => s.accessToken);
  const today = getServerToday();
  const [date, setDate] = useState(today);
  const [data, setData] = useState<CashierSummaryData | null>(null);
  const [loading, setLoading] = useState(false);

  const handleFetch = useCallback(async () => {
    if (!accessToken) return;
    setLoading(true);
    try {
      const result = await reportsService.cashierSummary({ date, token: accessToken });
      setData(result);
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [accessToken, date]);

  const summary = data || defaultSummary;

  const cards = [
    { label: 'Penjualan Hari Ini', value: summary.salesTotal },
    { label: 'Total Retur', value: summary.returnsTotal },
    { label: 'Total Biaya', value: summary.expensesTotal },
    { label: 'Setoran Diterima', value: summary.depositsReceived },
    { label: 'Kas Diharapkan', value: summary.expectedCash },
    { label: 'Selisih', value: summary.difference },
  ];

  return (
    <div className="flex h-full flex-col gap-3">
      <h1 className="text-xl font-bold">Rangkuman Kasir</h1>

      <div className="flex flex-wrap items-end gap-3 rounded-md border bg-muted/30 px-3 py-2">
        <div className="space-y-1">
          <Label className="text-xs text-muted-foreground">Tanggal</Label>
          <Input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="h-8 w-36"
          />
        </div>

        <Button size="sm" onClick={handleFetch} disabled={loading} className="gap-1.5">
          <Search className="h-3.5 w-3.5" />
          {loading ? 'Mencari...' : 'Tampilkan'}
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((c) => (
          <Card key={c.label}>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">{c.label}</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold">{data ? fmt(c.value) : '-'}</p>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
