'use client';

import { useState, useEffect } from 'react';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';

function formatNumber(n: number): string {
  return new Intl.NumberFormat('id-ID').format(n);
}

interface PosPaymentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  grandTotal: number;
  onConfirm: (amount: number) => void;
}

export function PosPaymentDialog({
  open,
  onOpenChange,
  grandTotal,
  onConfirm,
}: PosPaymentDialogProps) {
  const [amount, setAmount] = useState<string>('');
  const numAmount = Number(amount) || 0;
  const change = numAmount - grandTotal;
  const isValid = numAmount >= grandTotal;

  useEffect(() => {
    if (open) {
      setAmount('');
    }
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Pembayaran</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="text-center">
            <p className="text-sm text-muted-foreground">Total</p>
            <p className="text-3xl font-bold font-mono">{formatNumber(grandTotal)}</p>
          </div>
          <div className="space-y-2">
            <Label>Jumlah Bayar</Label>
            <Input
              type="number"
              placeholder="Jumlah Bayar"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              autoFocus
              className="text-lg font-mono"
            />
          </div>
          {numAmount > 0 && (
            <div className="text-center">
              <p className="text-sm text-muted-foreground">Kembalian</p>
              <p className="text-2xl font-bold font-mono">
                {change >= 0 ? formatNumber(change) : '-'}
              </p>
            </div>
          )}
        </div>
        <DialogFooter>
          <Button
            onClick={() => onConfirm(numAmount)}
            disabled={!isValid}
            className="w-full"
            aria-label="Bayar"
          >
            Bayar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
