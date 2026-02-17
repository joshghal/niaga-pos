'use client';

import { useState, useCallback } from 'react';
import { CalendarDays, Download, Printer, Search } from 'lucide-react';
import { type ColumnDef } from '@tanstack/react-table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuthStore } from '@/hooks/use-auth';
import { getServerToday } from '@/lib/server-time';
import { useRefreshOnFocus } from '@/components/window-manager/window-context';
import { DataTable } from './data-table';

function exportToCsv<T>(data: T[], columns: ColumnDef<T, unknown>[], filename: string) {
  const headers = columns
    .map((col) => {
      if (typeof col.header === 'string') return col.header;
      if ('accessorKey' in col && col.accessorKey) return String(col.accessorKey);
      if ('id' in col && col.id) return col.id;
      return '';
    })
    .filter(Boolean);

  const accessors = columns
    .map((col) => {
      if ('accessorKey' in col && col.accessorKey) return String(col.accessorKey);
      if ('id' in col && col.id) return col.id;
      return null;
    });

  const rows = data.map((row) =>
    accessors.map((key) => {
      if (!key) return '';
      const val = (row as Record<string, unknown>)[key];
      const str = val == null ? '' : String(val);
      return str.includes(',') || str.includes('"') || str.includes('\n')
        ? `"${str.replace(/"/g, '""')}"`
        : str;
    }).join(',')
  );

  const csv = [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${filename}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

interface ReportPageProps<T> {
  title: string;
  columns: ColumnDef<T, unknown>[];
  fetchFn: (params: { from: string; to: string; token: string }) => Promise<T[]>;
  // Optional extra filters rendered between date pickers and search button
  filters?: React.ReactNode;
  // Grand total row
  grandTotal?: (data: T[]) => Record<string, string | number>;
  grandTotalColumns?: string[];
  // Export
  onExport?: (data: T[]) => void;
  onPrint?: (data: T[]) => void;
  // Company name shown on print header
  companyName?: string;
}

export function ReportPage<T>({
  title,
  columns,
  fetchFn,
  filters,
  grandTotal,
  onExport,
  onPrint,
  companyName,
}: ReportPageProps<T>) {
  const accessToken = useAuthStore((s) => s.accessToken);

  // Default date range: first of current month to today
  const today = getServerToday();
  const firstOfMonth = today.slice(0, 8) + '01';

  const [dateFrom, setDateFrom] = useState(firstOfMonth);
  const [dateTo, setDateTo] = useState(today);
  const [data, setData] = useState<T[]>([]);
  const [loading, setLoading] = useState(false);

  const handleSearch = useCallback(async () => {
    if (!accessToken) return;
    setLoading(true);
    try {
      const result = await fetchFn({ from: dateFrom, to: dateTo, token: accessToken });
      setData(result);
    } catch {
      setData([]);
    } finally {
      setLoading(false);
    }
  }, [accessToken, dateFrom, dateTo, fetchFn]);

  // Refresh data when window regains focus
  useRefreshOnFocus(handleSearch);

  const totals = grandTotal ? grandTotal(data) : null;

  return (
    <div className="flex h-full flex-col gap-3">
      {/* Header */}
      <h1 className="text-xl font-bold">{title}</h1>

      {/* Print header — hidden on screen, visible on print */}
      <div className="print-only" style={{ textAlign: 'center', marginBottom: '16px' }}>
        <div style={{ fontSize: '18px', fontWeight: 'bold' }}>{companyName || 'POS GROSIR 6.0'}</div>
        <div style={{ fontSize: '16px', fontWeight: 'bold', marginTop: '8px' }}>{title}</div>
        <div style={{ fontSize: '12px', marginTop: '4px' }}>
          Periode: {dateFrom} s/d {dateTo}
        </div>
      </div>

      {/* Filter Bar (VB6: Frame filter with DTPickers) */}
      <div className="flex flex-wrap items-end gap-3 rounded-md border bg-muted/30 px-3 py-2">
        <div className="flex items-center gap-2">
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Dari Tanggal</Label>
            <Input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="h-8 w-36"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Sampai</Label>
            <Input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="h-8 w-36"
            />
          </div>
        </div>

        {filters}

        <Button size="sm" onClick={handleSearch} disabled={loading} className="gap-1.5">
          <Search className="h-3.5 w-3.5" />
          {loading ? 'Mencari...' : 'Tampilkan'}
        </Button>

        <div className="flex-1" />

        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            if (onPrint) {
              onPrint(data);
            } else {
              window.print();
            }
          }}
          disabled={data.length === 0}
          className="gap-1.5 text-xs"
        >
          <Printer className="h-3.5 w-3.5" />
          Cetak
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            if (onExport) {
              onExport(data);
            } else {
              exportToCsv(data, columns, title.replace(/\s+/g, '_'));
            }
          }}
          disabled={data.length === 0}
          className="gap-1.5 text-xs"
          data-testid="export-csv-btn"
        >
          <Download className="h-3.5 w-3.5" />
          Export
        </Button>
      </div>

      {/* Data Grid */}
      <div className="flex-1 min-h-0">
        <DataTable
          data={data}
          columns={columns}
          loading={loading}
          compact
          className="h-full"
        />
      </div>

      {/* Grand Total Row (VB6: summary at bottom) */}
      {totals && data.length > 0 && (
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
