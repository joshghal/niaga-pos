'use client';

import { PaymentType } from '@kompres/shared';
import { usePosStore } from '@/hooks/use-pos-store';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';

function formatNumber(n: number): string {
  return new Intl.NumberFormat('id-ID').format(n);
}

const paymentOptions = [
  { value: PaymentType.TUNAI, label: 'Tunai' },
  { value: PaymentType.KREDIT, label: 'Kredit' },
  { value: PaymentType.CREDIT_CARD, label: 'Kartu Kredit' },
  { value: PaymentType.DEBIT_CARD, label: 'Kartu Debit' },
  { value: PaymentType.TRANSFER, label: 'Transfer' },
  { value: 'giro' as any, label: 'Giro' },
];

interface PosFooterProps {
  customerPoints?: number;
}

export function PosFooter({ customerPoints = 0 }: PosFooterProps) {
  const subtotal = usePosStore((s) => s.getSubtotal());
  const taxTotal = usePosStore((s) => s.getTaxTotal());
  const grandTotal = usePosStore((s) => s.getGrandTotal());
  const paymentType = usePosStore((s) => s.paymentType);
  const setPaymentType = usePosStore((s) => s.setPaymentType);
  const downPayment = usePosStore((s) => s.downPayment);
  const setDownPayment = usePosStore((s) => s.setDownPayment);
  const dueDate = usePosStore((s) => s.dueDate);
  const setDueDate = usePosStore((s) => s.setDueDate);
  const cardNumber = usePosStore((s) => s.cardNumber);
  const setCardNumber = usePosStore((s) => s.setCardNumber);
  const bankName = usePosStore((s) => s.bankName);
  const setBankName = usePosStore((s) => s.setBankName);
  const giroNumber = usePosStore((s) => s.giroNumber);
  const setGiroNumber = usePosStore((s) => s.setGiroNumber);
  const giroDueDate = usePosStore((s) => s.giroDueDate);
  const setGiroDueDate = usePosStore((s) => s.setGiroDueDate);
  const headerDiscount = usePosStore((s) => s.headerDiscount);
  const setHeaderDiscount = usePosStore((s) => s.setHeaderDiscount);
  const pointsRedeemed = usePosStore((s) => s.pointsRedeemed);
  const setPointsRedeemed = usePosStore((s) => s.setPointsRedeemed);
  const clear = usePosStore((s) => s.clear);

  return (
    <div className="flex gap-6 border-t bg-card p-4">
      {/* Payment type */}
      <div className="space-y-2">
        <Label className="text-xs font-semibold uppercase text-muted-foreground">
          Pembayaran
        </Label>
        <RadioGroup
          value={paymentType}
          onValueChange={(v) => setPaymentType(v as PaymentType)}
          className="flex flex-wrap gap-3"
        >
          {paymentOptions.map((opt) => (
            <div key={opt.value} className="flex items-center gap-1.5">
              <RadioGroupItem value={opt.value} id={`pay-${opt.value}`} />
              <Label htmlFor={`pay-${opt.value}`} className="text-sm cursor-pointer">
                {opt.label}
              </Label>
            </div>
          ))}
        </RadioGroup>

        {paymentType === PaymentType.KREDIT && (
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

        {(paymentType === PaymentType.CREDIT_CARD || paymentType === PaymentType.DEBIT_CARD) && (
          <Input
            placeholder="Nomor Kartu"
            value={cardNumber}
            onChange={(e) => setCardNumber(e.target.value)}
            className="mt-2 max-w-[200px]"
          />
        )}

        {paymentType === PaymentType.TRANSFER && (
          <Input
            placeholder="Nama Bank"
            value={bankName}
            onChange={(e) => setBankName(e.target.value)}
            className="mt-2 max-w-[200px]"
          />
        )}

        {paymentType === ('giro' as any) && (
          <>
            <Input
              placeholder="Nomor Giro"
              value={giroNumber}
              onChange={(e) => setGiroNumber(e.target.value)}
              className="mt-2 max-w-[200px]"
            />
            <Input
              placeholder="Jatuh Tempo Giro"
              type="date"
              value={giroDueDate}
              onChange={(e) => setGiroDueDate(e.target.value)}
              className="mt-2 max-w-[200px]"
            />
          </>
        )}
      </div>

      {/* Header Discount */}
      <div className="space-y-1">
        <Label className="text-xs font-semibold uppercase text-muted-foreground">
          Diskon Transaksi
        </Label>
        <div className="flex items-center gap-1">
          <Input
            type="number"
            min="0"
            max="100"
            value={headerDiscount || ''}
            onChange={(e) => setHeaderDiscount(Number(e.target.value))}
            className="w-20 h-8"
            placeholder="0"
          />
          <span className="text-sm text-muted-foreground">%</span>
        </div>
      </div>

      {/* Points Redemption */}
      {customerPoints > 0 && (
        <div className="space-y-1">
          <Label className="text-xs font-semibold uppercase text-muted-foreground">
            Tukar Poin
          </Label>
          <div className="text-xs text-muted-foreground">
            Saldo: <span className="font-mono font-semibold">{formatNumber(customerPoints)}</span> poin
          </div>
          <div className="flex items-center gap-1">
            <Input
              type="number"
              min="0"
              max={customerPoints}
              value={pointsRedeemed || ''}
              onChange={(e) => setPointsRedeemed(Math.min(Number(e.target.value), customerPoints))}
              className="w-24 h-8"
              placeholder="0"
              data-testid="points-redeem-input"
            />
            <span className="text-xs text-muted-foreground">poin</span>
          </div>
        </div>
      )}

      {/* Totals */}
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

      {/* Actions */}
      <div className="flex flex-col gap-2 justify-end">
        <Button variant="outline" onClick={clear} aria-label="Batal">
          <kbd className="mr-1 rounded border bg-muted px-1 text-[10px] font-mono">F6</kbd>Batal
        </Button>
      </div>
    </div>
  );
}
