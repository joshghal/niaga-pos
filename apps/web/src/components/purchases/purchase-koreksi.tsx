'use client';

import { useState } from 'react';
import { useAuthStore } from '@/hooks/use-auth';
import { usePurchaseStore } from '@/hooks/use-purchase-store';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui/dialog';
import { apiClient } from '@/lib/api-client';

export function PurchaseKoreksiButton() {
  const accessToken = useAuthStore((s) => s.accessToken);
  const addItem = usePurchaseStore((s) => s.addItem);
  const updateItemDiscount = usePurchaseStore((s) => s.updateItemDiscount);
  const setSupplierId = usePurchaseStore((s) => s.setSupplierId);
  const clear = usePurchaseStore((s) => s.clear);

  const [open, setOpen] = useState(false);
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSearch = async () => {
    setError(null);
    setLoading(true);

    try {
      const result = await apiClient.get<{
        data: Array<{
          id: string;
          invoiceNumber: string;
          supplierId: string;
          items: Array<{
            productId: string;
            product: { code: string; name: string; unit: string; costPrice: number; stockActual: number };
            qty: number;
            purchasePrice: number;
            disc1: number;
            disc2: number;
            disc3: number;
            disc4: number;
          }>;
        }>;
      }>(`/purchases?invoiceNumber=${encodeURIComponent(invoiceNumber)}`, { token: accessToken || undefined });

      if (result.data.length === 0) {
        setError('Faktur tidak ditemukan');
        return;
      }

      const purchase = result.data[0];
      clear();
      setSupplierId(purchase.supplierId);

      for (let i = 0; i < purchase.items.length; i++) {
        const item = purchase.items[i];
        addItem({
          productId: item.productId,
          code: item.product.code,
          name: item.product.name,
          unit: item.product.unit,
          purchasePrice: item.purchasePrice,
          qty: item.qty,
          disc1: item.disc1,
          disc2: item.disc2,
          disc3: item.disc3,
          disc4: item.disc4,
        });
      }

      setOpen(false);
      setInvoiceNumber('');
    } catch (err: any) {
      setError(err.message || 'Gagal mencari faktur');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)} aria-label="Koreksi">
        Koreksi
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Koreksi Pembelian</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Nomor Faktur</Label>
              <Input
                placeholder="Nomor Faktur"
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
                autoFocus
              />
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
          </div>
          <DialogFooter>
            <Button onClick={handleSearch} disabled={loading || !invoiceNumber} aria-label="Cari">
              {loading ? 'Mencari...' : 'Cari'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
