'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { useAuthStore } from '@/hooks/use-auth';
import { useHotkeys } from '@/hooks/use-hotkeys';
import { usePrintServer } from '@/hooks/use-print-server';
import { salesService, type Sale } from '@/services/sales.service';
import { settingsService } from '@/services/settings.service';
import { useRefreshOnFocus } from '@/components/window-manager/window-context';
import { customersService } from '@/services/customers.service';
import { authService } from '@/services/auth.service';
import { ComboboxSearch } from '@/components/shared/combobox-search';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { SavingOverlay } from '@/components/shared/saving-overlay';

export default function SalesListPage() {
  const accessToken = useAuthStore((s) => s.accessToken);
  const user = useAuthStore((s) => s.user);
  const router = useRouter();
  const isAdmin = user?.role === 'super_admin' || user?.role === 'admin';

  const [sales, setSales] = useState<Sale[]>([]);
  const [loading, setLoading] = useState(false);
  const [customerId, setCustomerId] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [search, setSearch] = useState('');
  const [paymentTypeFilter, setPaymentTypeFilter] = useState('');

  // Detail dialog
  const [selectedSale, setSelectedSale] = useState<Sale | null>(null);
  // Cancel dialog
  const [cancelDialogSale, setCancelDialogSale] = useState<Sale | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [saving, setSaving] = useState(false);
  // Supervisor password dialog
  const [showPasswordDialog, setShowPasswordDialog] = useState(false);
  const [supervisorPassword, setSupervisorPassword] = useState('');
  const [pendingCancelSale, setPendingCancelSale] = useState<Sale | null>(null);
  const [passwordError, setPasswordError] = useState('');
  const { print, isConnected } = usePrintServer();

  const handlePrintSale = useCallback(async (sale: Sale) => {
    if (!accessToken) return;
    try {
      const detail = await salesService.getSale(sale.id, accessToken);
      const info = await settingsService.getCompanyInfo(accessToken);
      const saleData = {
        companyName: info.company_name || 'POS GROSIR 6.0',
        companyAddress: info.company_address || '',
        invoiceNumber: detail.invoiceNumber,
        saleDate: detail.saleDate,
        operator: user?.fullName || '',
        salesman: '',
        customerName: detail.customer?.name,
        items: (detail.items || []).map((d: any) => ({
          name: d.product?.name || d.productName || '',
          qty: d.quantity,
          unit: d.product?.unit || 'PCS',
          price: Number(d.sellPrice),
          discount: Number(d.discountPct) || 0,
          subtotal: Number(d.lineTotal),
        })),
        subtotal: Number(detail.total),
        discount: Number(detail.discount) || 0,
        tax: 0,
        total: Number(detail.total),
        paid: Number(detail.totalPaid) || Number(detail.total),
        change: 0,
        paymentType: (detail.paymentType || '').toUpperCase(),
      };
      if (isConnected) {
        print('thermal-80', saleData);
        toast.success('Mencetak struk...');
      } else {
        toast.info('Print server tidak terhubung');
      }
    } catch {
      toast.error('Gagal mengambil detail penjualan');
    }
  }, [accessToken, isConnected, print, user]);

  useHotkeys({
    f7: () => {
      if (selectedSale) {
        handlePrintSale(selectedSale);
      } else {
        toast.info('Pilih penjualan untuk dicetak');
      }
    },
    escape: () => {
      if (cancelDialogSale) { setCancelDialogSale(null); return; }
      if (selectedSale) { setSelectedSale(null); return; }
      return false;
    },
  });

  const loadSales = useCallback(async () => {
    if (!accessToken) return;
    setLoading(true);
    try {
      const params: Record<string, string> = {};
      if (customerId) params.customerId = customerId;
      if (dateFrom) params.dateFrom = dateFrom;
      if (dateTo) params.dateTo = dateTo;
      if (search) params.search = search;
      if (paymentTypeFilter) params.paymentType = paymentTypeFilter;
      const res = await salesService.listSales(params, accessToken);
      setSales(res.data);
    } catch {
      toast.error('Gagal memuat data penjualan');
    } finally {
      setLoading(false);
    }
  }, [accessToken, customerId, dateFrom, dateTo, search, paymentTypeFilter]);

  useEffect(() => {
    if (accessToken) loadSales();
  }, [accessToken]);

  useRefreshOnFocus(loadSales);

  const fetchCustomers = useCallback(async (searchText: string) => {
    try {
      const res = await customersService.getCustomers({ search: searchText, limit: 20 }, accessToken || '');
      return (res?.data ?? []).map((c) => ({ value: c.id, label: `${c.code} - ${c.name}` }));
    } catch {
      return [];
    }
  }, [accessToken]);

  const handlePasswordVerify = async () => {
    if (!supervisorPassword.trim()) {
      setPasswordError('Password wajib diisi');
      return;
    }
    try {
      await authService.login({ uid: 'admin', password: supervisorPassword });
      setShowPasswordDialog(false);
      setSupervisorPassword('');
      setPasswordError('');
      if (pendingCancelSale) {
        setCancelDialogSale(pendingCancelSale);
        setPendingCancelSale(null);
      }
    } catch {
      setPasswordError('Password supervisor salah');
      toast.error('Password supervisor salah');
    }
  };

  const handleCancel = async () => {
    if (!cancelDialogSale || !cancelReason.trim()) {
      toast.error('Alasan pembatalan wajib diisi');
      return;
    }
    setSaving(true);
    try {
      await salesService.cancelSale(cancelDialogSale.id, cancelReason, accessToken || '');
      toast.success('Penjualan berhasil dibatalkan');
      setCancelDialogSale(null);
      setCancelReason('');
      loadSales();
    } catch {
      toast.error('Gagal membatalkan penjualan');
    } finally {
      setSaving(false);
    }
  };

  const handleKoreksi = (sale: Sale) => {
    router.push(`/pos?koreksi=${sale.id}`);
  };

  const formatCurrency = (val: string | number) => {
    return `Rp ${Number(val).toLocaleString('id-ID')}`;
  };

  const getSettlementBadge = (sale: Sale) => {
    if (sale.isCancelled) return <Badge variant="outline">Dibatalkan</Badge>;
    if (sale.settlement === 'lunas') return <Badge variant="default">Lunas</Badge>;
    return <Badge variant="destructive">Belum Lunas</Badge>;
  };

  return (
    <div className="relative flex h-full flex-col gap-4 p-4">
      {saving && <SavingOverlay message="Menyimpan penjualan..." />}
      <h1 className="text-xl font-bold">Daftar Penjualan</h1>

      {/* Filter bar */}
      <div className="flex flex-wrap gap-2 items-end">
        <div className="w-48">
          <Label>Pelanggan</Label>
          <ComboboxSearch
            placeholder="Semua Pelanggan"
            fetchFn={fetchCustomers}
            onChange={setCustomerId}
            value={customerId || undefined}
          />
        </div>
        <div>
          <Label>Dari Tanggal</Label>
          <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
        </div>
        <div>
          <Label>Sampai Tanggal</Label>
          <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
        </div>
        <div>
          <Label>Tipe Bayar</Label>
          <Select value={paymentTypeFilter} onValueChange={setPaymentTypeFilter}>
            <SelectTrigger className="w-36">
              <SelectValue placeholder="Semua" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Semua</SelectItem>
              <SelectItem value="tunai">Tunai</SelectItem>
              <SelectItem value="kredit">Kredit</SelectItem>
              <SelectItem value="transfer">Transfer</SelectItem>
              <SelectItem value="debit_card">Debit Card</SelectItem>
              <SelectItem value="credit_card">Credit Card</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex-1">
          <Label>Cari</Label>
          <Input
            placeholder="Cari faktur / pelanggan..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Button onClick={loadSales} disabled={loading}>
          {loading ? 'Memuat...' : 'Cari'}
        </Button>
      </div>

      {/* Sales table */}
      <div className="flex-1 overflow-auto rounded-md border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 sticky top-0">
            <tr>
              <th className="p-2 text-left">Tanggal</th>
              <th className="p-2 text-left">No Faktur</th>
              <th className="p-2 text-left">Pelanggan</th>
              <th className="p-2 text-right">Total</th>
              <th className="p-2 text-left">Tipe Bayar</th>
              <th className="p-2 text-center">Status</th>
              {isAdmin && <th className="p-2 text-right">Laba</th>}
              <th className="p-2 text-center">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {sales.length === 0 ? (
              <tr>
                <td colSpan={isAdmin ? 8 : 7} className="p-4 text-center text-muted-foreground">
                  {loading ? 'Memuat...' : 'Tidak ada data penjualan'}
                </td>
              </tr>
            ) : (
              sales.map((sale) => (
                <tr key={sale.id} className="border-t hover:bg-muted/50">
                  <td className="p-2">{new Date(sale.saleDate).toLocaleDateString('id-ID')}</td>
                  <td className="p-2 font-mono text-xs">{sale.invoiceNumber}</td>
                  <td className="p-2">{sale.customer?.name || '-'}</td>
                  <td className="p-2 text-right">{formatCurrency(sale.total)}</td>
                  <td className="p-2 capitalize">{sale.paymentType}</td>
                  <td className="p-2 text-center">{getSettlementBadge(sale)}</td>
                  {isAdmin && (
                    <td className="p-2 text-right">{sale.profit ? formatCurrency(sale.profit) : '-'}</td>
                  )}
                  <td className="p-2 text-center space-x-1">
                    <Button size="sm" variant="outline" onClick={() => setSelectedSale(sale)}>
                      Lihat
                    </Button>
                    {!sale.isCancelled && (
                      <>
                        <Button size="sm" variant="outline" onClick={() => handleKoreksi(sale)}>
                          Koreksi
                        </Button>
                        <Button size="sm" variant="destructive" onClick={() => {
                          setPendingCancelSale(sale);
                          setShowPasswordDialog(true);
                          setSupervisorPassword('');
                          setPasswordError('');
                        }}>
                          Batalkan
                        </Button>
                      </>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Detail Dialog */}
      <Dialog open={!!selectedSale} onOpenChange={(open) => !open && setSelectedSale(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Detail Penjualan</DialogTitle>
          </DialogHeader>
          {selectedSale && (
            <div className="space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">No Faktur:</span>
                <span className="font-mono font-semibold">{selectedSale.invoiceNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Tanggal:</span>
                <span>{new Date(selectedSale.saleDate).toLocaleDateString('id-ID')}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Pelanggan:</span>
                <span>{selectedSale.customer?.name || '-'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Tipe Bayar:</span>
                <span className="capitalize">{selectedSale.paymentType}</span>
              </div>
              <div className="flex justify-between border-t pt-2">
                <span className="font-semibold">Total:</span>
                <span className="font-bold text-lg">{formatCurrency(selectedSale.total)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Terbayar:</span>
                <span>{formatCurrency(selectedSale.totalPaid)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Sisa:</span>
                <span>{formatCurrency(selectedSale.remaining)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Status:</span>
                {getSettlementBadge(selectedSale)}
              </div>
              {selectedSale.notes && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Catatan:</span>
                  <span>{selectedSale.notes}</span>
                </div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setSelectedSale(null)}>Tutup</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Supervisor Password Dialog */}
      <Dialog open={showPasswordDialog} onOpenChange={(open) => {
        if (!open) {
          setShowPasswordDialog(false);
          setPendingCancelSale(null);
          setSupervisorPassword('');
          setPasswordError('');
        }
      }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Verifikasi Supervisor</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm">Masukkan password supervisor untuk melanjutkan pembatalan.</p>
            <div className="space-y-2">
              <Label>Password Supervisor</Label>
              <Input
                type="password"
                placeholder="Password..."
                value={supervisorPassword}
                onChange={(e) => setSupervisorPassword(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') handlePasswordVerify(); }}
                data-testid="supervisor-password-input"
              />
              {passwordError && <p className="text-sm text-destructive">{passwordError}</p>}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => {
              setShowPasswordDialog(false);
              setPendingCancelSale(null);
            }}>Batal</Button>
            <Button onClick={handlePasswordVerify}>Verifikasi</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Cancel Dialog */}
      <Dialog open={!!cancelDialogSale} onOpenChange={(open) => !open && setCancelDialogSale(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Batalkan Penjualan</DialogTitle>
          </DialogHeader>
          {cancelDialogSale && (
            <div className="space-y-4">
              <p className="text-sm">
                Batalkan faktur <strong className="font-mono">{cancelDialogSale.invoiceNumber}</strong>?
              </p>
              <div className="space-y-2">
                <Label>Alasan Pembatalan</Label>
                <Input
                  placeholder="Masukkan alasan pembatalan..."
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancelDialogSale(null)}>Batal</Button>
            <Button variant="destructive" onClick={handleCancel} disabled={saving}>
              {saving ? 'Memproses...' : 'Ya, Batalkan'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
