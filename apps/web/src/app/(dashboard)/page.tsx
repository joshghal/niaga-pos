'use client';

import { useState, useEffect } from 'react';
import { ShoppingCart, Package, CreditCard, Banknote, AlertTriangle, FileText, Clock } from 'lucide-react';
import { useAuthStore } from '@/hooks/use-auth';
import { dashboardService, DashboardData } from '@/services/dashboard.service';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

const formatCurrency = (value: number) =>
  new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(value);

export default function DashboardPage() {
  const accessToken = useAuthStore((s) => s.accessToken);
  const user = useAuthStore((s) => s.user);
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!accessToken) return;
    dashboardService
      .getDashboardData(accessToken)
      .then(setData)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [accessToken]);

  const isAdmin = user?.role === 'super_admin' || user?.role === 'admin';

  if (loading) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <p className="text-muted-foreground">Memuat data...</p>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <p className="text-muted-foreground">Gagal memuat data dashboard.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Dashboard</h1>

      {/* Summary Cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Penjualan Hari Ini</CardTitle>
            <ShoppingCart className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatCurrency(data.salesToday.total)}</div>
            <p className="text-xs text-muted-foreground">{data.salesToday.count} transaksi</p>
            {isAdmin && data.salesToday.profit !== undefined && (
              <p className="text-xs text-green-600">Laba: {formatCurrency(data.salesToday.profit)}</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Pembelian Hari Ini</CardTitle>
            <Package className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatCurrency(data.purchasesToday.total)}</div>
            <p className="text-xs text-muted-foreground">{data.purchasesToday.count} transaksi</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Piutang</CardTitle>
            <CreditCard className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatCurrency(data.receivables.totalOutstanding)}</div>
            {data.receivables.overdueCount > 0 && (
              <p className="text-xs text-destructive">{data.receivables.overdueCount} jatuh tempo</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Hutang</CardTitle>
            <Banknote className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatCurrency(data.payables.totalOutstanding)}</div>
            {data.payables.overdueCount > 0 && (
              <p className="text-xs text-destructive">{data.payables.overdueCount} jatuh tempo</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Overdue Giros Alert */}
      {data.overdueGiros.length > 0 && (
        <Card className="border-destructive bg-red-50">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base text-destructive">
              <AlertTriangle className="h-4 w-4" />
              Giro Jatuh Tempo (Overdue)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="pb-2">No. Giro</th>
                  <th className="pb-2">Pelanggan</th>
                  <th className="pb-2 text-right">Jumlah</th>
                  <th className="pb-2 text-right">Jatuh Tempo</th>
                </tr>
              </thead>
              <tbody>
                {data.overdueGiros.map((g) => (
                  <tr key={g.id} className="border-b last:border-0">
                    <td className="py-2">{g.giroNumber}</td>
                    <td className="py-2">{g.customerName}</td>
                    <td className="py-2 text-right">{formatCurrency(g.amount)}</td>
                    <td className="py-2 text-right text-destructive font-medium">
                      {new Date(g.dueDate).toLocaleDateString('id-ID')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {/* Low Stock Products */}
      {data.lowStockProducts.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <AlertTriangle className="h-4 w-4 text-amber-500" />
              Stok Menipis
            </CardTitle>
          </CardHeader>
          <CardContent>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="pb-2">Kode</th>
                  <th className="pb-2">Nama Barang</th>
                  <th className="pb-2 text-right">Stok</th>
                  <th className="pb-2 text-right">Min. Stok</th>
                </tr>
              </thead>
              <tbody>
                {data.lowStockProducts.map((p) => (
                  <tr key={p.id} className="border-b last:border-0">
                    <td className="py-2">{p.code}</td>
                    <td className="py-2">{p.name}</td>
                    <td className="py-2 text-right text-destructive font-medium">{p.stockActual}</td>
                    <td className="py-2 text-right">{p.minStock}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {/* Giro Due Soon */}
      {data.giroDueSoon.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <FileText className="h-4 w-4 text-blue-500" />
              Giro Jatuh Tempo (7 Hari)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="pb-2">No. Giro</th>
                  <th className="pb-2">Pelanggan</th>
                  <th className="pb-2 text-right">Jumlah</th>
                  <th className="pb-2 text-right">Jatuh Tempo</th>
                </tr>
              </thead>
              <tbody>
                {data.giroDueSoon.map((g) => (
                  <tr key={g.id} className="border-b last:border-0">
                    <td className="py-2">{g.giroNumber}</td>
                    <td className="py-2">{g.customerName}</td>
                    <td className="py-2 text-right">{formatCurrency(g.amount)}</td>
                    <td className="py-2 text-right">{new Date(g.dueDate).toLocaleDateString('id-ID')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {/* Recent Sales */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Clock className="h-4 w-4 text-muted-foreground" />
            Transaksi Terakhir
          </CardTitle>
        </CardHeader>
        <CardContent>
          {data.recentSales.length === 0 ? (
            <p className="text-sm text-muted-foreground">Belum ada transaksi.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="pb-2">No. Faktur</th>
                  <th className="pb-2">Pelanggan</th>
                  <th className="pb-2 text-right">Total</th>
                  <th className="pb-2 text-right">Tanggal</th>
                </tr>
              </thead>
              <tbody>
                {data.recentSales.map((s) => (
                  <tr key={s.id} className="border-b last:border-0">
                    <td className="py-2">{s.invoiceNumber}</td>
                    <td className="py-2">{s.customerName || '-'}</td>
                    <td className="py-2 text-right">{formatCurrency(s.total)}</td>
                    <td className="py-2 text-right">{new Date(s.date).toLocaleDateString('id-ID')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
