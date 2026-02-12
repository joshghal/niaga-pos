'use client';

import { useRef, useState } from 'react';
import { Printer } from 'lucide-react';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { ThermalReceipt } from '@/components/receipts/thermal-receipt';

type PrintFormat = 'thermal-80' | 'thermal-58' | 'dot-matrix' | 'a4';

interface ReceiptItem {
  name: string;
  qty: number;
  unit: string;
  sellPrice: number;
  lineTotal: number;
}

interface PosReceiptDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  invoiceNumber: string;
  saleDate: string;
  customerName: string;
  salesmanName?: string;
  paymentType?: string;
  items: ReceiptItem[];
  subtotal: number;
  taxTotal: number;
  grandTotal: number;
  paidAmount?: number;
  change?: number;
  cashierName?: string;
  companyName?: string;
}

export function PosReceiptDialog({
  open,
  onOpenChange,
  invoiceNumber,
  saleDate,
  customerName,
  salesmanName,
  paymentType,
  items,
  subtotal,
  taxTotal,
  grandTotal,
  paidAmount,
  change,
  cashierName,
  companyName,
}: PosReceiptDialogProps) {
  const receiptRef = useRef<HTMLDivElement>(null);
  const [printFormat, setPrintFormat] = useState<PrintFormat>('thermal-80');

  const handlePrint = () => {
    if (receiptRef.current) {
      const printWindow = window.open('', '_blank', 'width=350,height=600');
      if (printWindow) {
        printWindow.document.write('<html><body>');
        printWindow.document.write(receiptRef.current.innerHTML);
        printWindow.document.write('</body></html>');
        printWindow.document.close();
        printWindow.print();
      }
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Struk Penjualan</DialogTitle>
        </DialogHeader>
        <div className="flex items-center gap-2 text-sm">
          <span className="text-muted-foreground">Format:</span>
          <select
            value={printFormat}
            onChange={(e) => setPrintFormat(e.target.value as PrintFormat)}
            className="rounded-md border bg-background px-2 py-1 text-sm"
            data-testid="print-format-select"
          >
            <option value="thermal-80">Thermal 80mm</option>
            <option value="thermal-58">Thermal 58mm</option>
            <option value="dot-matrix">Dot Matrix</option>
            <option value="a4">A4</option>
          </select>
        </div>
        <div ref={receiptRef} className="flex justify-center">
          {(printFormat === 'thermal-80' || printFormat === 'thermal-58') ? (
            <ThermalReceipt
              companyName={companyName || 'POS GROSIR 6.0'}
              companyAddress=""
              invoiceNumber={invoiceNumber}
              saleDate={saleDate}
              customerName={customerName}
              salesmanName={salesmanName}
              paymentType={paymentType}
              items={items}
              subtotal={subtotal}
              taxTotal={taxTotal}
              grandTotal={grandTotal}
              paidAmount={paidAmount}
              change={change}
              cashierName={cashierName}
            />
          ) : (
            <div className="flex items-center justify-center py-8 text-sm text-muted-foreground">
              Format ini memerlukan print server
            </div>
          )}
        </div>
        <DialogFooter className="flex gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Tutup
          </Button>
          <Button onClick={handlePrint}>
            <Printer className="mr-2 h-4 w-4" />
            Cetak
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
