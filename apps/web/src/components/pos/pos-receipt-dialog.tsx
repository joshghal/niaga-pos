'use client';

import { useRef } from 'react';
import { Printer } from 'lucide-react';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { ThermalReceipt } from '@/components/receipts/thermal-receipt';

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
        <div ref={receiptRef} className="flex justify-center">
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
