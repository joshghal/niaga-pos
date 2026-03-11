'use client';

import { useState, useEffect } from 'react';
import { toast } from 'sonner';
import { PaymentType } from '@kompres/shared';
import { usePosStore, type PosItem } from '@/hooks/use-pos-store';
import { useAuthStore } from '@/hooks/use-auth';
import { salesService, type CreateSalePayload } from '@/services/sales.service';
import { settingsService } from '@/services/settings.service';
import { getServerNow } from '@/lib/server-time';
import { usePrintServer } from '@/hooks/use-print-server';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { PosPaymentDialog } from './pos-payment-dialog';
import { PosReceiptDialog } from './pos-receipt-dialog';

interface PosSaveButtonProps {
  isUmum?: boolean;
  creditLimit?: number;
  outstandingAr?: number;
  customerName?: string;
  depositBalance?: number;
}

interface ReceiptData {
  invoiceNumber: string;
  saleDate: string;
  customerName: string;
  salesmanName?: string;
  paymentType?: string;
  items: Array<{ name: string; qty: number; unit: string; sellPrice: number; lineTotal: number }>;
  subtotal: number;
  taxTotal: number;
  grandTotal: number;
  paidAmount?: number;
  change?: number;
  cashierName?: string;
}

export function PosSaveButton({ isUmum, creditLimit, outstandingAr, customerName, depositBalance }: PosSaveButtonProps) {
  const items = usePosStore((s) => s.items);
  const paymentType = usePosStore((s) => s.paymentType);
  const customerId = usePosStore((s) => s.customerId);
  const salesmanId = usePosStore((s) => s.salesmanId);
  const salesmanName = usePosStore((s) => s.salesmanName);
  const downPayment = usePosStore((s) => s.downPayment);
  const taxRate = usePosStore((s) => s.taxRate);
  const saleDate = usePosStore((s) => s.saleDate);
  const dueDate = usePosStore((s) => s.dueDate);
  const notes = usePosStore((s) => s.notes);
  const cardNumber = usePosStore((s) => s.cardNumber);
  const bankName = usePosStore((s) => s.bankName);
  const koreksiSaleId = usePosStore((s) => s.koreksiSaleId);
  const giroNumber = usePosStore((s) => s.giroNumber);
  const giroDueDate = usePosStore((s) => s.giroDueDate);
  const headerDiscount = usePosStore((s) => s.headerDiscount);
  const subtotal = usePosStore((s) => s.getSubtotal());
  const taxTotal = usePosStore((s) => s.getTaxTotal());
  const grandTotal = usePosStore((s) => s.getGrandTotal());
  const clear = usePosStore((s) => s.clear);
  const accessToken = useAuthStore((s) => s.accessToken);
  const user = useAuthStore((s) => s.user);

  const { openDrawer } = usePrintServer();
  const [saving, setSaving] = useState(false);
  const [showPayment, setShowPayment] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receiptData, setReceiptData] = useState<ReceiptData | null>(null);
  const [companyName, setCompanyName] = useState('');
  const [companyAddress, setCompanyAddress] = useState('');
  const [useDeposit, setUseDeposit] = useState(false);
  const [salesmanRequired, setSalesmanRequired] = useState(false);

  useEffect(() => {
    if (accessToken) {
      settingsService.getCompanyInfo(accessToken).then((info) => {
        setCompanyName(info.company_name || '');
        setCompanyAddress(info.company_address || '');
      }).catch(() => {});
      settingsService.getSetting('salesman_required', accessToken).then((setting) => {
        setSalesmanRequired(setting.value === 'true');
      }).catch(() => {});
    }
  }, [accessToken]);

  const handleSave = () => {
    setError(null);

    if (items.length === 0) {
      setError('Keranjang kosong');
      return;
    }

    if (salesmanRequired && !salesmanId) {
      toast.error('Salesman wajib dipilih');
      setError('Salesman wajib dipilih');
      return;
    }

    if (isUmum && paymentType === PaymentType.KREDIT) {
      setError('UMUM tidak bisa kredit');
      return;
    }

    if (
      paymentType === PaymentType.KREDIT &&
      creditLimit != null &&
      creditLimit > 0
    ) {
      const currentOa = outstandingAr ?? 0;
      const dp = downPayment || 0;
      if ((grandTotal - dp) + currentOa > creditLimit) {
        setError('Melebihi limit kredit pelanggan');
        return;
      }
    }

    if (paymentType === PaymentType.KREDIT && downPayment >= grandTotal && grandTotal > 0) {
      toast.error('DP tidak boleh >= total. Gunakan pembayaran tunai.');
      setError('DP tidak boleh >= total');
      return;
    }

    if (
      (paymentType === PaymentType.CREDIT_CARD ||
        paymentType === PaymentType.DEBIT_CARD)
    ) {
      if (!cardNumber?.trim()) {
        setError('Nomor kartu wajib diisi');
        return;
      }
      if (!/^\d{4,}$/.test(cardNumber.trim())) {
        toast.error('Nomor kartu harus minimal 4 digit angka');
        setError('Format nomor kartu tidak valid');
        return;
      }
    }

    if (paymentType === 'giro' as any) {
      if (!giroNumber?.trim()) {
        setError('Nomor giro wajib diisi');
        return;
      }
      if (!giroDueDate) {
        setError('Jatuh tempo giro wajib diisi');
        return;
      }
    }

    if (paymentType === PaymentType.KREDIT) {
      // Auto-set dueDate to today + 30 days if not set
      if (!dueDate) {
        const defaultDueDate = getServerNow();
        defaultDueDate.setDate(defaultDueDate.getDate() + 30);
        usePosStore.getState().setDueDate(defaultDueDate.toISOString().slice(0, 10));
      }
      doSave(); // Kredit saves directly (no payment needed)
    } else {
      setShowPayment(true); // All non-kredit need payment dialog
    }
  };

  const doSave = async (paidAmount?: number) => {
    setSaving(true);
    const savedItems = [...items];
    const savedSubtotal = subtotal;
    const savedTaxTotal = taxTotal;
    const savedGrandTotal = grandTotal;
    const savedSaleDate = saleDate;

    try {
      const isKredit = paymentType === PaymentType.KREDIT;
      const payload: CreateSalePayload = {
        customerId: customerId || '',
        salesmanId: salesmanId || undefined,
        paymentType,
        downPayment: isKredit ? downPayment : undefined,
        dueDate: isKredit ? (dueDate || usePosStore.getState().dueDate) : undefined,
        totalPaid: !isKredit ? paidAmount : undefined,
        taxRate,
        notes,
        cardNumber,
        bankName,
        useDeposit: useDeposit || undefined,
        giroNumber: giroNumber || undefined,
        giroDueDate: giroDueDate || undefined,
        discount: headerDiscount || undefined,
        items: items.map((i) => ({
          productId: i.productId,
          quantity: i.qty,
          sellPrice: isKredit ? i.sellPrice : undefined,
          discountPct: i.discount,
          taxPct: i.taxPct || undefined,
        })),
      };

      let result;
      if (koreksiSaleId) {
        result = await salesService.correctSale(koreksiSaleId, payload, accessToken || '');
      } else {
        result = await salesService.createSale(payload, accessToken || '');
      }

      const invoiceNumber = result.data.invoiceNumber;
      toast.success(`Penjualan berhasil: ${invoiceNumber}`);

      // Show low-stock warnings from backend
      const saleWarnings: string[] = result.data.warnings || [];
      for (const w of saleWarnings) {
        toast.warning(w, { duration: 8000 });
      }

      setReceiptData({
        invoiceNumber,
        saleDate: savedSaleDate,
        customerName: customerName || '',
        salesmanName: salesmanName || '',
        paymentType: paymentType,
        items: savedItems.map((i) => ({
          name: i.name,
          qty: i.qty,
          unit: i.unit,
          sellPrice: i.sellPrice,
          lineTotal: i.lineTotal,
        })),
        subtotal: savedSubtotal,
        taxTotal: savedTaxTotal,
        grandTotal: savedGrandTotal,
        paidAmount,
        change: paidAmount ? paidAmount - savedGrandTotal : undefined,
        cashierName: user?.fullName,
      });

      // VB6: cash drawer opens on payment Enter
      openDrawer();

      clear();
      setShowPayment(false);
    } catch (err: any) {
      toast.error(err.message || 'Gagal menyimpan penjualan');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="space-y-2">
        {depositBalance && depositBalance > 0 && (
          <div className="flex items-center gap-4 text-sm">
            <div className="text-muted-foreground">
              Deposit: <span className="font-mono font-semibold">Rp {depositBalance.toLocaleString('id-ID')}</span>
            </div>
            <div className="flex items-center gap-2">
              <Checkbox
                id="use-deposit"
                checked={useDeposit}
                onCheckedChange={(checked) => setUseDeposit(!!checked)}
              />
              <Label htmlFor="use-deposit" className="cursor-pointer text-sm">
                Potong Deposit
              </Label>
            </div>
          </div>
        )}
        <Button onClick={handleSave} disabled={saving} className="min-w-[120px]" aria-label="Simpan">
          {saving ? 'Menyimpan...' : <><kbd className="mr-1 rounded border bg-muted px-1 text-[10px] font-mono">F7</kbd>Simpan</>}
        </Button>
        {error && <p className="text-sm text-destructive">{error}</p>}
      </div>
      <PosPaymentDialog
        open={showPayment}
        onOpenChange={setShowPayment}
        grandTotal={grandTotal}
        onConfirm={(amount) => doSave(amount)}
      />
      <PosReceiptDialog
        open={receiptData !== null}
        onOpenChange={(open) => { if (!open) setReceiptData(null); }}
        invoiceNumber={receiptData?.invoiceNumber || ''}
        saleDate={receiptData?.saleDate || ''}
        customerName={receiptData?.customerName || ''}
        salesmanName={receiptData?.salesmanName}
        paymentType={receiptData?.paymentType}
        items={receiptData?.items || []}
        subtotal={receiptData?.subtotal || 0}
        taxTotal={receiptData?.taxTotal || 0}
        grandTotal={receiptData?.grandTotal || 0}
        paidAmount={receiptData?.paidAmount}
        change={receiptData?.change}
        cashierName={receiptData?.cashierName}
        companyName={companyName || undefined}
      />
    </>
  );
}
