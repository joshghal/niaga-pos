'use client';

import { useState, useMemo, useCallback } from 'react';
import { Search } from 'lucide-react';
import { type ColumnDef } from '@tanstack/react-table';
import { Button } from '@/components/ui/button';
import { useAuthStore } from '@/hooks/use-auth';
import { DataTable } from '@/components/shared/data-table';
import { reportsService, type AgingRow } from '@/services/reports.service';

const fmt = (v: number) => 'Rp ' + Number(v).toLocaleString('id-ID');

export default function ArAgingPage() {
  const accessToken = useAuthStore((s) => s.accessToken);
  const [data, setData] = useState<AgingRow[]>([]);
  const [loading, setLoading] = useState(false);

  const columns: ColumnDef<AgingRow, unknown>[] = useMemo(
    () => [
      { accessorKey: 'customerName', header: 'Pelanggan' },
      { accessorKey: 'current', header: '0-30 Hari', cell: ({ row }) => fmt(row.original.current) },
      { accessorKey: 'days30', header: '31-60 Hari', cell: ({ row }) => fmt(row.original.days30) },
      { accessorKey: 'days60', header: '61-90 Hari', cell: ({ row }) => fmt(row.original.days60) },
      { accessorKey: 'days90', header: '91-120 Hari', cell: ({ row }) => fmt(row.original.days90) },
      { accessorKey: 'over90', header: '>120 Hari', cell: ({ row }) => fmt(row.original.over90) },
      { accessorKey: 'total', header: 'Total', cell: ({ row }) => fmt(row.original.total) },
    ],
    [],
  );

  const handleFetch = useCallback(async () => {
    if (!accessToken) return;
    setLoading(true);
    try {
      const result = await reportsService.arAging(accessToken);
      setData(result);
    } catch {
      setData([]);
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  const totals = useMemo(() => {
    if (data.length === 0) return null;
    return {
      '0-30': data.reduce((s, r) => s + Number(r.current), 0),
      '31-60': data.reduce((s, r) => s + Number(r.days30), 0),
      '61-90': data.reduce((s, r) => s + Number(r.days60), 0),
      '91-120': data.reduce((s, r) => s + Number(r.days90), 0),
      '>120': data.reduce((s, r) => s + Number(r.over90), 0),
      Total: data.reduce((s, r) => s + Number(r.total), 0),
    };
  }, [data]);

  return (
    <div className="flex h-full flex-col gap-3">
      <h1 className="text-xl font-bold">Laporan Aging Piutang</h1>

      <div className="flex items-end gap-3 rounded-md border bg-muted/30 px-3 py-2">
        <Button size="sm" onClick={handleFetch} disabled={loading} className="gap-1.5">
          <Search className="h-3.5 w-3.5" />
          {loading ? 'Mencari...' : 'Tampilkan'}
        </Button>
      </div>

      <div className="flex-1 min-h-0">
        <DataTable data={data} columns={columns} loading={loading} compact className="h-full" />
      </div>

      {totals && (
        <div className="flex items-center justify-end gap-4 rounded-md border bg-muted/50 px-4 py-2 font-mono text-sm font-semibold">
          {Object.entries(totals).map(([label, value]) => (
            <div key={label} className="flex items-center gap-2">
              <span className="text-muted-foreground">{label}:</span>
              <span>{typeof value === 'number' ? value.toLocaleString('id-ID') : value}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
