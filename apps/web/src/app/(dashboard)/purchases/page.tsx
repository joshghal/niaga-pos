'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { useAuthStore } from '@/hooks/use-auth';
import { useHotkeys } from '@/hooks/use-hotkeys';
import { usePrintServer } from '@/hooks/use-print-server';
import { purchasesService } from '@/services/purchases.service';
import { settingsService } from '@/services/settings.service';
import { useRefreshOnFocus } from '@/components/window-manager/window-context';
import { suppliersService } from '@/services/suppliers.service';
import { ComboboxSearch } from '@/components/shared/combobox-search';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';

interface PurchaseListItem {
  id: string;
  invoiceNumber: string;
  purchaseDate: string;
  supplierId: string;
  purchaseType: string;
  total: string;
  downPayment?: string;
  settlement?: string;
  isCancelled?: boolean;
  supplier?: { code: string; name: string };
}

export default function PurchaseListPage() {
  const accessToken = useAuthStore((s) => s.accessToken);
  const router = useRouter();

  const [purchases, setPurchases] = useState<PurchaseListItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [supplierId, setSupplierId] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [search, setSearch] = useState('');

  // Detail dialog
  const [selectedPurchase, setSelectedPurchase] = useState<PurchaseListItem | null>(null);
  const { print, isConnected } = usePrintServer();

  const handlePrintPurchase = useCallback(async (purchase: PurchaseListItem) => {
    if (!accessToken) return;
    try {
      const detail = await purchasesService.getPurchase(purchase.id, accessToken);
      const info = await settingsService.getCompanyInfo(accessToken);
      const purchaseData = {
        companyName: info.company_name || 'POS GROSIR 6.0',
        companyAddress: info.company_address || '',
        invoiceNumber: detail.data.invoiceNumber,
        purchaseDate: detail.data.purchaseDate,
        supplierName: detail.data.supplier?.name || '',
        supplierCode: detail.data.supplier?.code || '',
        operator: '',
        items: (detail.data.details || []).map((d: any) => ({
          name: d.product?.name || '',
          qty: d.quantity,
          unit: d.product?.unit || 'PCS',
          price: Number(d.purchasePrice),
          subtotal: Number(d.lineTotal),
        })),
        subtotal: Number(detail.data.subtotal) || Number(detail.data.total),
        discount: 0,
        tax: Number(detail.data.tax) || 0,
        total: Number(detail.data.total),
        paymentType: (detail.data.purchaseType || '').toUpperCase(),
        notes: detail.data.notes,
      };
      if (isConnected) {
        print('purchase-receipt', purchaseData);
        toast.success('Mencetak nota pembelian...');
      } else {
        toast.info('Print server tidak terhubung');
      }
    } catch {
      toast.error('Gagal mengambil detail pembelian');
    }
  }, [accessToken, isConnected, print]);

  useHotkeys({
    f7: () => {
      if (selectedPurchase) {
        handlePrintPurchase(selectedPurchase);
      } else {
        toast.info('Pilih pembelian untuk dicetak');
      }
    },
    escape: () => {
      if (selectedPurchase) { setSelectedPurchase(null); return; }
      return false;
    },
  });

  const loadData = useCallback(async () => {
    if (!accessToken) return;
    setLoading(true);
    try {
      const params: Record<string, string> = {};
      if (supplierId) params.supplierId = supplierId;
      if (dateFrom) params.dateFrom = dateFrom;
      if (dateTo) params.dateTo = dateTo;
      if (search) params.search = search;
      const res = await purchasesService.listPurchases(params, accessToken);
      setPurchases(res.data);
    } catch {
      toast.error('Gagal memuat data pembelian');
    } finally {
      setLoading(false);
    }
  }, [accessToken, supplierId, dateFrom, dateTo, search]);

  useEffect(() => {
    if (accessToken) loadData();
  }, [accessToken]);

  useRefreshOnFocus(loadData);

  const fetchSuppliers = useCallback(async (searchText: string) => {
    try {
      const res = await suppliersService.getSuppliers({ search: searchText, limit: 20 }, accessToken || '');
      return (res?.data ?? []).map((s) => ({ value: s.id, label: `${s.code} - ${s.name}` }));
    } catch {
      return [];
    }
  }, [accessToken]);

  const handleKoreksi = (purchase: PurchaseListItem) => {
    router.push(`/purchases/new?edit=${purchase.id}`);
  };

  const formatCurrency = (val: string | number) => {
    return `Rp ${Number(val).toLocaleString('id-ID')}`;
  };

  const getSettlementBadge = (purchase: PurchaseListItem) => {
    if (purchase.isCancelled) return <Badge variant="outline">Dibatalkan</Badge>;
    if (purchase.settlement === 'lunas') return <Badge variant="default">Lunas</Badge>;
    return <Badge variant="destructive">Belum Lunas</Badge>;
  };

  return (
    <div className="flex h-full flex-col gap-4 p-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">Daftar Pembelian</h1>
        <Button onClick={() => router.push('/purchases/new')}>Pembelian Baru</Button>
      </div>

      {/* Filter bar */}
      <div className="flex flex-wrap gap-2 items-end">
        <div className="min-w-[250px] flex-1">
          <Label>Supplier</Label>
          <ComboboxSearch
            placeholder="Semua Supplier"
            fetchFn={fetchSuppliers}
            onChange={setSupplierId}
            value={supplierId || undefined}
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
        <div className="flex-1">
          <Label>Cari</Label>
          <Input
            placeholder="Cari faktur / supplier..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Button onClick={loadData} disabled={loading}>
          {loading ? 'Memuat...' : 'Cari'}
        </Button>
      </div>

      {/* Purchases table */}
      <div className="flex-1 overflow-auto rounded-md border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 sticky top-0">
            <tr>
              <th className="p-2 text-left">Tanggal</th>
              <th className="p-2 text-left">No Faktur</th>
              <th className="p-2 text-left">Supplier</th>
              <th className="p-2 text-right">Total</th>
              <th className="p-2 text-left">Tipe Bayar</th>
              <th className="p-2 text-center">Status</th>
              <th className="p-2 text-center">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {purchases.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-4 text-center text-muted-foreground">
                  {loading ? 'Memuat...' : 'Tidak ada data pembelian'}
                </td>
              </tr>
            ) : (
              purchases.map((purchase) => (
                <tr key={purchase.id} className="border-t hover:bg-muted/50">
                  <td className="p-2">{new Date(purchase.purchaseDate).toLocaleDateString('id-ID')}</td>
                  <td className="p-2 font-mono text-xs">{purchase.invoiceNumber}</td>
                  <td className="p-2">{purchase.supplier?.name || '-'}</td>
                  <td className="p-2 text-right">{formatCurrency(purchase.total)}</td>
                  <td className="p-2 capitalize">{purchase.purchaseType}</td>
                  <td className="p-2 text-center">{getSettlementBadge(purchase)}</td>
                  <td className="p-2 text-center space-x-1">
                    <Button size="sm" variant="outline" onClick={() => setSelectedPurchase(purchase)}>
                      Lihat
                    </Button>
                    {!purchase.isCancelled && (
                      <Button size="sm" variant="outline" onClick={() => handleKoreksi(purchase)}>
                        Koreksi
                      </Button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Detail Dialog */}
      <Dialog open={!!selectedPurchase} onOpenChange={(open) => !open && setSelectedPurchase(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Detail Pembelian</DialogTitle>
          </DialogHeader>
          {selectedPurchase && (
            <div className="space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">No Faktur:</span>
                <span className="font-mono font-semibold">{selectedPurchase.invoiceNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Tanggal:</span>
                <span>{new Date(selectedPurchase.purchaseDate).toLocaleDateString('id-ID')}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Supplier:</span>
                <span>{selectedPurchase.supplier?.name || '-'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Tipe Bayar:</span>
                <span className="capitalize">{selectedPurchase.purchaseType}</span>
              </div>
              <div className="flex justify-between border-t pt-2">
                <span className="font-semibold">Total:</span>
                <span className="font-bold text-lg">{formatCurrency(selectedPurchase.total)}</span>
              </div>
              {selectedPurchase.downPayment && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">DP:</span>
                  <span>{formatCurrency(selectedPurchase.downPayment)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-muted-foreground">Status:</span>
                {getSettlementBadge(selectedPurchase)}
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setSelectedPurchase(null)}>Tutup</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
