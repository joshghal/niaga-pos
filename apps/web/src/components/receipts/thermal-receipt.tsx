'use client';

import { terbilang, formatRupiah } from '@kompres/shared';

interface ReceiptItem {
  name: string;
  qty: number;
  unit: string;
  sellPrice: number;
  lineTotal: number;
}

interface ThermalReceiptProps {
  companyName: string;
  companyAddress: string;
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
  customerPoints?: number;
  note1?: string;
  note2?: string;
}

function formatDate(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function fmt(n: number): string {
  return new Intl.NumberFormat('id-ID').format(n);
}

export function ThermalReceipt({
  companyName,
  companyAddress,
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
  customerPoints,
  note1,
  note2,
}: ThermalReceiptProps) {
  return (
    <div
      data-receipt
      style={{ width: '302px', fontFamily: 'monospace', fontSize: '12px', padding: '8px' }}
    >
      {/* Header */}
      <div style={{ textAlign: 'center', marginBottom: '8px' }}>
        <div style={{ fontWeight: 'bold', fontSize: '14px' }}>{companyName}</div>
        <div>{companyAddress}</div>
      </div>

      <div style={{ borderTop: '1px dashed #000', marginBottom: '4px' }} />

      {/* Invoice info */}
      <div style={{ marginBottom: '4px' }}>
        <div>No: {invoiceNumber}</div>
        <div>Tgl: {formatDate(saleDate)}</div>
        <div>Pelanggan: {customerName}</div>
        {customerAddress && <div>{customerAddress}</div>}
        {customerPoints != null && customerPoints > 0 && (
          <div>Poin: {customerPoints.toLocaleString('id-ID')}</div>
        )}
        {cashierName && <div>Kasir: {cashierName}</div>}
        {salesmanName && <div>Sales: {salesmanName}</div>}
        {paymentType && <div>Pembayaran: {paymentType.toUpperCase()}</div>}
      </div>

      <div style={{ borderTop: '1px dashed #000', marginBottom: '4px' }} />

      {/* Items */}
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <tbody>
          {items.map((item, idx) => (
            <tr key={idx}>
              <td style={{ verticalAlign: 'top' }}>
                <div>{item.name}</div>
                <div>
                  {item.qty} {item.unit} x {fmt(item.sellPrice)}
                </div>
              </td>
              <td style={{ textAlign: 'right', verticalAlign: 'top' }}>
                {fmt(item.lineTotal)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <div style={{ borderTop: '1px dashed #000', margin: '4px 0' }} />

      {/* Totals */}
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <span>Subtotal</span>
        <span>{fmt(subtotal)}</span>
      </div>
      {taxTotal > 0 && (
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span>PPN</span>
          <span>{fmt(taxTotal)}</span>
        </div>
      )}
      <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 'bold' }}>
        <span>TOTAL</span>
        <span>{fmt(grandTotal)}</span>
      </div>

      {paidAmount != null && (
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span>Bayar</span>
          <span>{fmt(paidAmount)}</span>
        </div>
      )}
      {change != null && change > 0 && (
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span>Kembali</span>
          <span>{fmt(change)}</span>
        </div>
      )}

      <div style={{ borderTop: '1px dashed #000', margin: '4px 0' }} />

      {/* Terbilang */}
      <div style={{ textAlign: 'center', fontStyle: 'italic', fontSize: '11px' }}>
        # {terbilang(Math.floor(grandTotal))} rupiah #
      </div>

      {(note1 || note2) && (
        <div style={{ borderTop: '1px dashed #000', margin: '4px 0' }} />
      )}
      {note1 && <div style={{ fontSize: '11px' }}>{note1}</div>}
      {note2 && <div style={{ fontSize: '11px' }}>{note2}</div>}

      <div style={{ textAlign: 'center', marginTop: '8px', fontSize: '11px' }}>
        Terima kasih atas kunjungan Anda
      </div>
    </div>
  );
}
