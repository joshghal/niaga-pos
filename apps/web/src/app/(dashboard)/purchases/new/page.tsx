'use client';

import { useCallback, useState } from 'react';
import { toast } from 'sonner';
import { useRouter } from 'next/navigation';
import { PurchaseType } from '@kompres/shared';
import { usePurchaseStore } from '@/hooks/use-purchase-store';
import { useAuthStore } from '@/hooks/use-auth';
import { useHotkeys } from '@/hooks/use-hotkeys';
import { purchasesService } from '@/services/purchases.service';
import { suppliersService } from '@/services/suppliers.service';
import { PurchaseGrid } from '@/components/purchases/purchase-grid';
import { ComboboxSearch } from '@/components/shared/combobox-search';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';

function formatNumber(n: number): string {
  return new Intl.NumberFormat('id-ID').format(n);
}

export default function NewPurchasePage() {
  const router = useRouter();
  const items = usePurchaseStore((s) => s.items);
  const removeItem = usePurchaseStore((s) => s.removeItem);
  const supplierId = usePurchaseStore((s) => s.supplierId);
  const setSupplierId = usePurchaseStore((s) => s.setSupplierId);
  const purchaseType = usePurchaseStore((s) => s.purchaseType);
  const setPurchaseType = usePurchaseStore((s) => s.setPurchaseType);
  const downPayment = usePurchaseStore((s) => s.downPayment);
  const setDownPayment = usePurchaseStore((s) => s.setDownPayment);
  const purchaseDate = usePurchaseStore((s) => s.purchaseDate);
  const invoiceNumber = usePurchaseStore((s) => s.invoiceNumber);
  const setInvoiceNumber = usePurchaseStore((s) => s.setInvoiceNumber);
  const dueDate = usePurchaseStore((s) => s.dueDate);
  const setDueDate = usePurchaseStore((s) => s.setDueDate);
  const taxRate = usePurchaseStore((s) => s.taxRate);
  const notes = usePurchaseStore((s) => s.notes);
  const setNotes = usePurchaseStore((s) => s.setNotes);
  const subtotal = usePurchaseStore((s) => s.getSubtotal());
  const taxTotal = usePurchaseStore((s) => s.getTaxTotal());
  const grandTotal = usePurchaseStore((s) => s.getGrandTotal());
  const clear = usePurchaseStore((s) => s.clear);
  const accessToken = useAuthStore((s) => s.accessToken);

  const [saving, setSaving] = useState(false);

  useHotkeys({
    f1: () => {
      const input = document.querySelector<HTMLInputElement>('input[placeholder="Kode Barang"]');
      input?.focus();
    },
    f4: () => handleSave(),
    f5: () => {
      const currentItems = usePurchaseStore.getState().items;
      if (currentItems.length > 0) {
        removeItem(currentItems.length - 1);
      }
    },
    f6: () => clear(),
    f8: () => {
      const trigger = document.querySelector<HTMLButtonElement>('[data-purchase-supplier] button');
      trigger?.focus();
      trigger?.click();
    },
    escape: () => router.back(),
  });

  const fetchSuppliers = useCallback(async (search: string) => {
    try {
      const res = await suppliersService.getSuppliers({ search, limit: 20 }, accessToken || '');
      return res.data.map((s) => ({
        value: s.id,
        label: `${s.code} - ${s.name}`,
      }));
    } catch {
      return [];
    }
  }, [accessToken]);

  const handleSave = async () => {
    if (!supplierId) {
      toast.error('Pilih supplier terlebih dahulu');
      return;
    }
    if (items.length === 0) {
      toast.error('Belum ada barang');
      return;
    }

    setSaving(true);
    try {
      const result = await purchasesService.createPurchase(
        {
          supplierId,
          purchaseType,
          taxRate,
          downPayment: purchaseType === PurchaseType.KREDIT ? downPayment : undefined,
          dueDate: purchaseType === PurchaseType.KREDIT ? dueDate : undefined,
          invoiceNumber: invoiceNumber || undefined,
          purchaseDate,
          details: items.map((i) => ({
            productId: i.productId,
            quantity: i.qty,
            purchasePrice: i.purchasePrice,
            sellPrice: i.sellPrice || undefined,
            discount1: i.disc1,
            discount2: i.disc2,
            discount3: i.disc3,
            discount4: i.disc4,
            taxPct: i.taxPct || undefined,
          })),
        },
        accessToken || ''
      );
      toast.success(`Pembelian berhasil: ${result.invoiceNumber}`);
      clear();
    } catch (err: any) {
      toast.error(err.message || 'Gagal menyimpan pembelian');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex h-full flex-col gap-4">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-xl font-bold">Pembelian Baru</h1>
        <div className="flex items-center gap-3">
          <div className="w-[250px]" data-purchase-supplier>
            <ComboboxSearch
              placeholder="Pilih Supplier"
              fetchFn={fetchSuppliers}
              onChange={setSupplierId}
              value={supplierId || undefined}
            />
          </div>
          <div className="w-[200px]">
            <Input
              placeholder="No. Faktur (opsional)"
              value={invoiceNumber}
              onChange={(e) => setInvoiceNumber(e.target.value)}
            />
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-auto">
        <PurchaseGrid />
      </div>

      <div className="px-4">
        <Input
          placeholder="Catatan..."
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className="max-w-md"
        />
      </div>

      <div className="flex gap-6 border-t bg-card p-4">
        <div className="space-y-2">
          <Label className="text-xs font-semibold uppercase text-muted-foreground">
            Pembayaran
          </Label>
          <RadioGroup
            value={purchaseType}
            onValueChange={(v) => setPurchaseType(v as PurchaseType)}
            className="flex gap-3"
          >
            <div className="flex items-center gap-1.5">
              <RadioGroupItem value={PurchaseType.TUNAI} id="pur-tunai" />
              <Label htmlFor="pur-tunai" className="text-sm cursor-pointer">Tunai</Label>
            </div>
            <div className="flex items-center gap-1.5">
              <RadioGroupItem value={PurchaseType.KREDIT} id="pur-kredit" />
              <Label htmlFor="pur-kredit" className="text-sm cursor-pointer">Kredit</Label>
            </div>
            <div className="flex items-center gap-1.5">
              <RadioGroupItem value={PurchaseType.KONVERSI} id="pur-konversi" />
              <Label htmlFor="pur-konversi" className="text-sm cursor-pointer">Konversi</Label>
            </div>
          </RadioGroup>
          {purchaseType === PurchaseType.KREDIT && (
            <>
              <Input
                placeholder="Uang Muka (DP)"
                type="number"
                value={downPayment || ''}
                onChange={(e) => setDownPayment(Number(e.target.value))}
                className="mt-2 max-w-[200px]"
              />
              <Input
                placeholder="Jatuh Tempo (YYYY-MM-DD)"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="mt-2 max-w-[200px]"
              />
            </>
          )}
        </div>

        <div className="ml-auto space-y-1 text-right">
          <div className="text-sm text-muted-foreground">
            Subtotal: <span className="font-mono">{formatNumber(subtotal)}</span>
          </div>
          <div className="text-sm text-muted-foreground">
            PPN: <span className="font-mono">{formatNumber(taxTotal)}</span>
          </div>
          <div className="text-3xl font-bold font-mono">
            {formatNumber(grandTotal)}
          </div>
        </div>

        <div className="flex flex-col gap-2 justify-end">
          <Button
            onClick={handleSave}
            disabled={saving}
            className="min-w-[120px]"
            aria-label="Simpan"
          >
            {saving ? 'Menyimpan...' : <><kbd className="mr-1 rounded border bg-muted px-1 text-[10px] font-mono">F4</kbd>Simpan</>}
          </Button>
          <Button variant="outline" onClick={clear} aria-label="Batal">
            <kbd className="mr-1 rounded border bg-muted px-1 text-[10px] font-mono">F6</kbd>Batal
          </Button>
        </div>
      </div>
    </div>
  );
}
