'use client';

import { useState } from 'react';
import { useAuthStore } from '@/hooks/use-auth';
import { usePosStore } from '@/hooks/use-pos-store';
import { UserRole } from '@kompres/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui/dialog';
import { apiClient } from '@/lib/api-client';

export function PosKoreksiButton() {
  const user = useAuthStore((s) => s.user);
  const accessToken = useAuthStore((s) => s.accessToken);
  const addItem = usePosStore((s) => s.addItem);
  const updateItemDiscount = usePosStore((s) => s.updateItemDiscount);
  const setCustomerId = usePosStore((s) => s.setCustomerId);
  const setPaymentType = usePosStore((s) => s.setPaymentType);
  const setSalesmanId = usePosStore((s) => s.setSalesmanId);
  const setSaleDate = usePosStore((s) => s.setSaleDate);
  const setNotes = usePosStore((s) => s.setNotes);
  const setKoreksiSaleId = usePosStore((s) => s.setKoreksiSaleId);
  const clear = usePosStore((s) => s.clear);

  const [open, setOpen] = useState(false);
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isAdmin = user?.role === UserRole.SUPER_ADMIN || user?.role === UserRole.ADMIN;

  if (!isAdmin) {
    return null;
  }

  const handleSearch = async () => {
    setError(null);
    setLoading(true);

    try {
      // Step 1: Search sales by invoice number using 'search' param
      const searchResult = await apiClient.get<{
        data: Array<{ id: string; invoiceNumber: string }>;
        meta: any;
      }>(`/sales?search=${encodeURIComponent(invoiceNumber)}`, { token: accessToken || '' });

      if (searchResult.data.length === 0) {
        setError('Faktur tidak ditemukan');
        return;
      }

      // Step 2: Get full sale detail using findOne
      const saleResult = await apiClient.get<{
        data: {
          id: string;
          invoiceNumber: string;
          customerId: string;
          salesmanId?: string;
          paymentType: string;
          saleDate: string;
          notes?: string;
          details: Array<{
            productId: string;
            product: { id: string; code: string; name: string; unit: string; barcode: string };
            quantity: number;
            sellPrice: string; // Decimal as string
            discountPct: string; // Decimal as string
          }>;
        };
      }>(`/sales/${searchResult.data[0].id}`, { token: accessToken || '' });

      const sale = saleResult.data;
      clear();
      setCustomerId(sale.customerId);
      setPaymentType(sale.paymentType as any); // PaymentType enum value
      setSalesmanId(sale.salesmanId || null);
      setSaleDate(sale.saleDate.slice(0, 10)); // Extract date portion from ISO string
      setNotes(sale.notes || '');

      // Step 3: Map sale details to cart items
      for (let i = 0; i < sale.details.length; i++) {
        const detail = sale.details[i];
        addItem({
          productId: detail.productId,
          code: detail.product.code,
          name: detail.product.name,
          unit: detail.product.unit,
          sellPrice: Number(detail.sellPrice),
          costPrice: 0, // Not available from sale detail
          stockActual: 0,
          qty: detail.quantity,
        });
        const disc = Number(detail.discountPct);
        if (disc > 0) {
          updateItemDiscount(i, disc);
        }
      }

      setKoreksiSaleId(searchResult.data[0].id);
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
            <DialogTitle>Koreksi Penjualan</DialogTitle>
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
