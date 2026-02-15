'use client';

import { useCallback, useState, useEffect } from 'react';
import { toast } from 'sonner';
import { useRouter, useSearchParams } from 'next/navigation';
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
import { Checkbox } from '@/components/ui/checkbox';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';

function formatNumber(n: number): string {
  return new Intl.NumberFormat('id-ID').format(n);
}

export default function NewPurchasePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const addItem = usePurchaseStore((s) => s.addItem);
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
  const [createKasEntry, setCreateKasEntry] = useState(false);
  const [isValidation, setIsValidation] = useState(false);
  const [taxInvoiceNo, setTaxInvoiceNo] = useState('');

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
    escape: () => false,
  });

  // Pre-fill from PO conversion (orders page "Terima Barang")
  useEffect(() => {
    const fromOrder = searchParams.get('fromOrder');
    const fromSupplierId = searchParams.get('supplierId');
    if (fromOrder) {
      try {
        const orderItems = JSON.parse(fromOrder) as Array<{
          productId: string; code: string; name: string; unit: string; qty: number; purchasePrice: number;
        }>;
        orderItems.forEach((oi) => {
          addItem({
            productId: oi.productId,
            code: oi.code,
            name: oi.name,
            unit: oi.unit,
            purchasePrice: oi.purchasePrice,
            qty: oi.qty,
          });
        });
      } catch { /* ignore parse errors */ }
    }
    if (fromSupplierId) {
      setSupplierId(fromSupplierId);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchSuppliers = useCallback(async (search: string) => {
    try {
      const res = await suppliersService.getSuppliers({ search, limit: 20 }, accessToken || '');
      return (res?.data ?? []).map((s) => ({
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

    // Auto-set dueDate to today + 30 days if kredit and not set
    let effectiveDueDate = dueDate;
    if (purchaseType === PurchaseType.KREDIT && !dueDate) {
      const defaultDueDate = new Date();
      defaultDueDate.setDate(defaultDueDate.getDate() + 30);
      effectiveDueDate = defaultDueDate.toISOString().slice(0, 10);
      setDueDate(effectiveDueDate);
    }

    setSaving(true);
    try {
      const result = await purchasesService.createPurchase(
        {
          supplierId,
          purchaseType,
          taxRate,
          downPayment: purchaseType === PurchaseType.KREDIT ? downPayment : undefined,
          dueDate: purchaseType === PurchaseType.KREDIT ? effectiveDueDate : undefined,
          invoiceNumber: invoiceNumber || undefined,
          purchaseDate,
          createKasEntry: createKasEntry || undefined,
          isValidation: isValidation || undefined,
          taxInvoiceNo: taxInvoiceNo || undefined,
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

        <div className="flex flex-col gap-3">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <Checkbox
                id="create-kas"
                checked={createKasEntry}
                onCheckedChange={(checked) => setCreateKasEntry(!!checked)}
              />
              <Label htmlFor="create-kas" className="cursor-pointer text-sm">
                Potong Kas
              </Label>
            </div>
            <div className="flex items-center gap-2">
              <Checkbox
                id="is-validation"
                checked={isValidation}
                onCheckedChange={(checked) => setIsValidation(!!checked)}
              />
              <Label htmlFor="is-validation" className="cursor-pointer text-sm">
                Validasi
              </Label>
            </div>
            <div className="space-y-1">
              <Label htmlFor="tax-invoice" className="text-sm">No. Faktur Pajak</Label>
              <Input
                id="tax-invoice"
                placeholder="No. Faktur Pajak (opsional)"
                value={taxInvoiceNo}
                onChange={(e) => setTaxInvoiceNo(e.target.value)}
                className="max-w-[200px]"
              />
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
    </div>
  );
}
