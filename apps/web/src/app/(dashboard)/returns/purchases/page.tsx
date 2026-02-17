'use client';

import { useState, useEffect } from 'react';
import { toast } from 'sonner';
import { useAuthStore } from '@/hooks/use-auth';
import { useHotkeys } from '@/hooks/use-hotkeys';
import { usePrintServer } from '@/hooks/use-print-server';
import { getServerToday, getServerDaysAgo } from '@/lib/server-time';
import { purchasesService } from '@/services/purchases.service';
import { returnsService, type PurchaseReturn } from '@/services/returns.service';
import { Camera } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SavingOverlay } from '@/components/shared/saving-overlay';
import { CameraScanner } from '@/components/shared/camera-scanner';

interface PurchaseDetail {
  productId: string;
  code: string;
  name: string;
  quantity: number;
  purchasePrice: string;
}

interface ReturnItem extends PurchaseDetail {
  qtyRetur: number;
}

export default function PurchaseReturnsPage() {
  const accessToken = useAuthStore((s) => s.accessToken);
  const [invoiceSearch, setInvoiceSearch] = useState('');
  const [selectedPurchase, setSelectedPurchase] = useState<any>(null);
  const [returnItems, setReturnItems] = useState<ReturnItem[]>([]);
  const [history, setHistory] = useState<PurchaseReturn[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [dateRange, setDateRange] = useState({
    from: getServerDaysAgo(30),
    to: getServerToday(),
  });

  const { print, isConnected } = usePrintServer();

  useHotkeys({
    f4: () => handleSave(),
    f6: () => {
      setSelectedPurchase(null);
      setReturnItems([]);
      setInvoiceSearch('');
    },
    f7: () => {
      if (!selectedPurchase || returnItems.length === 0) {
        toast.info('Tidak ada data retur untuk dicetak');
        return;
      }
      const returnData = {
        companyName: 'POS GROSIR 6.0',
        returnNumber: `RB-${Date.now()}`,
        returnDate: getServerToday(),
        originalInvoice: selectedPurchase.invoiceNumber || '',
        supplierName: selectedPurchase.supplier?.name || '',
        operator: '',
        returnType: 'purchase',
        items: returnItems.filter((i: any) => i.returnQty > 0).map((i: any) => ({
          name: i.productName || i.name || '',
          qty: i.returnQty,
          unit: i.unit || 'PCS',
          price: Number(i.purchasePrice || i.price) || 0,
          subtotal: (i.returnQty || 0) * (Number(i.purchasePrice || i.price) || 0),
        })),
        total: returnItems.filter((i: any) => i.returnQty > 0).reduce((sum: number, i: any) =>
          sum + (i.returnQty || 0) * (Number(i.purchasePrice || i.price) || 0), 0),
      };
      if (isConnected) {
        print('return-receipt', returnData);
        toast.success('Mencetak nota retur...');
      } else {
        toast.info('Print server tidak terhubung');
      }
    },
    escape: () => {
      if (selectedPurchase || returnItems.length || invoiceSearch) {
        setSelectedPurchase(null);
        setReturnItems([]);
        setInvoiceSearch('');
        return;
      }
      return false;
    },
  });

  useEffect(() => {
    if (!accessToken) return;
    loadHistory();
  }, [accessToken, dateRange]);

  const loadHistory = async () => {
    try {
      const res = await returnsService.getPurchaseReturns(
        { from: dateRange.from, to: dateRange.to, limit: 50 },
        accessToken || ''
      );
      setHistory(res.data);
    } catch {
      toast.error('Gagal memuat riwayat retur');
    }
  };

  const handleSearch = async () => {
    if (!invoiceSearch.trim() || !accessToken) return;
    setLoading(true);
    try {
      const purchase = await purchasesService.getPurchase(invoiceSearch.trim(), accessToken!);
      setSelectedPurchase(purchase);
      setReturnItems(
        (purchase.details || []).map((item: any) => ({
          productId: item.productId,
          code: item.product?.code || '',
          name: item.product?.name || '',
          quantity: item.quantity,
          purchasePrice: item.purchasePrice,
          qtyRetur: 0,
        }))
      );
      toast.success('Faktur ditemukan');
    } catch {
      toast.error('Faktur tidak ditemukan');
      setSelectedPurchase(null);
      setReturnItems([]);
    } finally {
      setLoading(false);
    }
  };

  const handleQtyChange = (index: number, value: string) => {
    const qty = parseInt(value) || 0;
    setReturnItems((prev) => {
      const updated = [...prev];
      const max = updated[index].quantity;
      updated[index] = { ...updated[index], qtyRetur: Math.min(qty, max) };
      return updated;
    });
  };

  const handleSave = async () => {
    if (!selectedPurchase || !accessToken) return;
    const itemsToReturn = returnItems.filter((i) => i.qtyRetur > 0);
    if (itemsToReturn.length === 0) {
      toast.error('Tidak ada item yang diretur');
      return;
    }
    setSaving(true);
    try {
      await returnsService.createPurchaseReturn(
        {
          purchaseHeaderId: selectedPurchase.id,
          items: itemsToReturn.map((i) => ({
            productId: i.productId,
            quantity: i.qtyRetur,
            reason: 'Retur Pembelian',
          })),
        },
        accessToken
      );
      toast.success('Retur berhasil disimpan');
      setSelectedPurchase(null);
      setReturnItems([]);
      setInvoiceSearch('');
      loadHistory();
    } catch {
      toast.error('Gagal menyimpan retur');
    } finally {
      setSaving(false);
    }
  };

  const formatCurrency = (val: string | number) => {
    return `Rp ${Number(val).toLocaleString('id-ID')}`;
  };

  const calculateSubtotal = (item: ReturnItem) => {
    return Number(item.purchasePrice) * item.qtyRetur;
  };

  return (
    <div className="relative flex h-full flex-col gap-4 p-4">
      {saving && <SavingOverlay message="Menyimpan retur..." />}
      <h1 className="text-xl font-bold">Retur Pembelian</h1>

      {/* Search */}
      <div className="flex gap-2">
        <div className="flex-1">
          <Label>Cari Faktur (ID)</Label>
          <Input
            value={invoiceSearch}
            onChange={(e) => setInvoiceSearch(e.target.value)}
            placeholder="Masukkan ID Faktur"
            onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
          />
        </div>
        <Button onClick={handleSearch} disabled={loading} className="mt-6">
          {loading ? 'Mencari...' : 'Cari'}
        </Button>
        <Button variant="outline" className="mt-6" onClick={() => setCameraOpen(true)} title="Scan barcode faktur">
          <Camera className="h-4 w-4" />
        </Button>
      </div>

      <CameraScanner
        open={cameraOpen}
        onScan={async (code) => {
          setCameraOpen(false);
          setInvoiceSearch(code);
          setLoading(true);
          try {
            const purchase = await purchasesService.getPurchase(code.trim(), accessToken!);
            setSelectedPurchase(purchase);
            setReturnItems(
              (purchase.details || []).map((item: any) => ({
                productId: item.productId,
                code: item.product?.code || '',
                name: item.product?.name || '',
                quantity: item.quantity,
                purchasePrice: item.purchasePrice,
                qtyRetur: 0,
              }))
            );
            toast.success('Faktur ditemukan');
          } catch {
            toast.error('Faktur tidak ditemukan');
          } finally {
            setLoading(false);
          }
        }}
        onClose={() => setCameraOpen(false)}
      />

      {/* Invoice Details */}
      {selectedPurchase && (
        <div className="rounded-md border p-4 space-y-2">
          <div className="grid grid-cols-3 gap-2 text-sm">
            <div>
              <span className="font-semibold">No Faktur:</span> {selectedPurchase.invoiceNumber}
            </div>
            <div>
              <span className="font-semibold">Tanggal:</span> {new Date(selectedPurchase.purchaseDate).toLocaleDateString('id-ID')}
            </div>
            <div>
              <span className="font-semibold">Supplier:</span> {selectedPurchase.supplier?.name || '-'}
            </div>
            <div>
              <span className="font-semibold">Total:</span> {formatCurrency(selectedPurchase.total || 0)}
            </div>
          </div>
        </div>
      )}

      {/* Return Items Grid */}
      {returnItems.length > 0 && (
        <div className="flex-1 overflow-auto rounded-md border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 sticky top-0">
              <tr>
                <th className="p-2 text-left">Kode</th>
                <th className="p-2 text-left">Nama</th>
                <th className="p-2 text-right">Qty Beli</th>
                <th className="p-2 text-right">Qty Retur</th>
                <th className="p-2 text-right">Harga</th>
                <th className="p-2 text-right">Subtotal</th>
              </tr>
            </thead>
            <tbody>
              {returnItems.map((item, idx) => (
                <tr key={idx} className="border-t">
                  <td className="p-2">{item.code}</td>
                  <td className="p-2">{item.name}</td>
                  <td className="p-2 text-right">{item.quantity}</td>
                  <td className="p-2">
                    <Input
                      type="number"
                      min="0"
                      max={item.quantity}
                      value={item.qtyRetur}
                      onChange={(e) => handleQtyChange(idx, e.target.value)}
                      className="h-8 w-20 text-right"
                    />
                  </td>
                  <td className="p-2 text-right">{formatCurrency(item.purchasePrice)}</td>
                  <td className="p-2 text-right">{formatCurrency(calculateSubtotal(item))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {selectedPurchase && (
        <div className="flex justify-end">
          <Button onClick={handleSave} disabled={saving} className="w-32">
            {saving ? 'Menyimpan...' : 'Simpan'}
          </Button>
        </div>
      )}

      {/* History */}
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <Label>Riwayat Retur</Label>
          <Input
            type="date"
            value={dateRange.from}
            onChange={(e) => setDateRange((prev) => ({ ...prev, from: e.target.value }))}
            className="w-40 h-8"
          />
          <span>s/d</span>
          <Input
            type="date"
            value={dateRange.to}
            onChange={(e) => setDateRange((prev) => ({ ...prev, to: e.target.value }))}
            className="w-40 h-8"
          />
        </div>
        <div className="rounded-md border max-h-64 overflow-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 sticky top-0">
              <tr>
                <th className="p-2 text-left">Tanggal</th>
                <th className="p-2 text-left">No Faktur</th>
                <th className="p-2 text-left">Produk</th>
                <th className="p-2 text-right">Qty</th>
              </tr>
            </thead>
            <tbody>
              {history.length === 0 ? (
                <tr>
                  <td colSpan={4} className="p-4 text-center text-muted-foreground">
                    Tidak ada data
                  </td>
                </tr>
              ) : (
                history.map((ret) => (
                  <tr key={ret.id} className="border-t">
                    <td className="p-2">{new Date(ret.returnDate).toLocaleDateString('id-ID')}</td>
                    <td className="p-2">{ret.purchaseHeader?.invoiceNumber || '-'}</td>
                    <td className="p-2">{ret.product?.name || '-'}</td>
                    <td className="p-2 text-right">{ret.quantity}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
