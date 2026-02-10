'use client';

import { useState, useEffect } from 'react';
import { toast } from 'sonner';
import { PaymentType } from '@kompres/shared';
import { usePosStore, type PosItem } from '@/hooks/use-pos-store';
import { useAuthStore } from '@/hooks/use-auth';
import { salesService } from '@/services/sales.service';
import { settingsService } from '@/services/settings.service';
import { Button } from '@/components/ui/button';
import { PosPaymentDialog } from './pos-payment-dialog';
import { PosReceiptDialog } from './pos-receipt-dialog';

interface PosSaveButtonProps {
  isUmum?: boolean;
  creditLimit?: number;
  outstandingAr?: number;
  customerName?: string;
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

export function PosSaveButton({ isUmum, creditLimit, outstandingAr, customerName }: PosSaveButtonProps) {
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
  const subtotal = usePosStore((s) => s.getSubtotal());
  const taxTotal = usePosStore((s) => s.getTaxTotal());
  const grandTotal = usePosStore((s) => s.getGrandTotal());
  const clear = usePosStore((s) => s.clear);
  const accessToken = useAuthStore((s) => s.accessToken);
  const user = useAuthStore((s) => s.user);

  const [saving, setSaving] = useState(false);
  const [showPayment, setShowPayment] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receiptData, setReceiptData] = useState<ReceiptData | null>(null);
  const [companyName, setCompanyName] = useState('');
  const [companyAddress, setCompanyAddress] = useState('');

  useEffect(() => {
    if (accessToken) {
      settingsService.getCompanyInfo(accessToken).then((info) => {
        setCompanyName(info.company_name || '');
        setCompanyAddress(info.company_address || '');
      }).catch(() => {});
    }
  }, [accessToken]);

  const handleSave = () => {
    setError(null);

    if (items.length === 0) {
      setError('Keranjang kosong');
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
      if (grandTotal + currentOa > creditLimit) {
        setError('Melebihi limit kredit pelanggan');
        return;
      }
    }

    if (
      (paymentType === PaymentType.CREDIT_CARD ||
        paymentType === PaymentType.DEBIT_CARD) &&
      !cardNumber?.trim()
    ) {
      setError('Nomor kartu wajib diisi');
      return;
    }

    if (paymentType === PaymentType.KREDIT) {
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
      const result = await salesService.createSale(
        {
          customerId: customerId || '',
          salesmanId: salesmanId || undefined,
          paymentType,
          downPayment: isKredit ? downPayment : undefined,
          dueDate: isKredit ? dueDate : undefined,
          totalPaid: !isKredit ? paidAmount : undefined,
          taxRate,
          saleDate,
          notes,
          cardNumber,
          bankName,
          items: items.map((i) => ({
            productId: i.productId,
            quantity: i.qty,
            sellPrice: isKredit ? i.sellPrice : undefined,
            discountPct: i.discount,
            taxPct: i.taxPct || undefined,
          })),
        },
        accessToken || ''
      );

      const invoiceNumber = result.data.invoiceNumber;
      toast.success(`Penjualan berhasil: ${invoiceNumber}`);

      // After successful save AND before clear(), cancel original sale if koreksi
      if (koreksiSaleId) {
        try {
          await salesService.cancelSale(koreksiSaleId, `Koreksi: diganti ${invoiceNumber}`, accessToken || '');
        } catch {
          toast.warning('Faktur baru berhasil, tapi gagal membatalkan faktur lama');
        }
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
      <div className="space-y-1">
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
