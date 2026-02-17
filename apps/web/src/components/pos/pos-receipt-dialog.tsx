'use client';

import { useRef } from 'react';
import { ThermalReceipt } from '@/components/receipts/thermal-receipt';
import { PrintDialog } from '@/components/shared/print-dialog';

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
  customerAddress?: string;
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
  companyAddress?: string;
  dueDate?: string;
  downPayment?: number;
  cardNumber?: string;
  notes?: string;
}

/** Map FE receipt props → print server SaleData shape */
function adaptToSaleData(props: Omit<PosReceiptDialogProps, 'open' | 'onOpenChange'>) {
  return {
    companyName: props.companyName || 'POS GROSIR 6.0',
    companyAddress: props.companyAddress || '',
    invoiceNumber: props.invoiceNumber,
    saleDate: props.saleDate,
    operator: props.cashierName || '',
    salesman: props.salesmanName,
    customerName: props.customerName,
    customerAddress: props.customerAddress,
    items: props.items.map((i) => ({
      name: i.name,
      qty: i.qty,
      unit: i.unit,
      price: i.sellPrice,
      discount: 0,
      subtotal: i.lineTotal,
    })),
    subtotal: props.subtotal,
    discount: 0,
    tax: props.taxTotal,
    total: props.grandTotal,
    paid: props.paidAmount ?? props.grandTotal,
    change: props.change ?? 0,
    paymentType: (props.paymentType || 'tunai').toUpperCase(),
    notes: props.notes,
    dueDate: props.dueDate,
    downPayment: props.downPayment,
    cardNumber: props.cardNumber,
  };
}

export function PosReceiptDialog({
  open,
  onOpenChange,
  invoiceNumber,
  saleDate,
  customerName,
  customerAddress,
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
  companyAddress,
  dueDate,
  downPayment,
  cardNumber,
  notes,
}: PosReceiptDialogProps) {
  const receiptRef = useRef<HTMLDivElement>(null);

  const saleData = adaptToSaleData({
    invoiceNumber, saleDate, customerName, customerAddress, salesmanName,
    paymentType, items, subtotal, taxTotal, grandTotal, paidAmount,
    change, cashierName, companyName, companyAddress, dueDate,
    downPayment, cardNumber, notes,
  });

  const handleBrowserPrint = () => {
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
    <PrintDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Cetak Struk"
      defaultFormat="thermal-80"
      data={saleData}
      onBrowserPrint={handleBrowserPrint}
      preview={
        <div ref={receiptRef}>
          <ThermalReceipt
            companyName={companyName || 'POS GROSIR 6.0'}
            companyAddress={companyAddress || ''}
            invoiceNumber={invoiceNumber}
            saleDate={saleDate}
            customerName={customerName}
            customerAddress={customerAddress}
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
      }
    />
  );
}
