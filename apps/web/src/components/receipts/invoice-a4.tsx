'use client';

import { terbilang } from '@kompres/shared';

interface InvoiceItem {
  name: string;
  qty: number;
  unit: string;
  sellPrice: number;
  discount: number;
  lineTotal: number;
}

interface InvoiceA4Props {
  companyName: string;
  companyAddress: string;
  companyPhone?: string;
  invoiceNumber: string;
  saleDate: string;
  customerName: string;
  customerAddress?: string;
  items: InvoiceItem[];
  subtotal: number;
  taxTotal: number;
  grandTotal: number;
  salesmanName?: string;
}

function formatDate(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

function fmt(n: number): string {
  return new Intl.NumberFormat('id-ID').format(n);
}

export function InvoiceA4({
  companyName,
  companyAddress,
  companyPhone,
  invoiceNumber,
  saleDate,
  customerName,
  customerAddress,
  items,
  subtotal,
  taxTotal,
  grandTotal,
  salesmanName,
}: InvoiceA4Props) {
  return (
    <div
      data-invoice
      style={{
        width: '210mm',
        minHeight: '297mm',
        fontFamily: 'Arial, sans-serif',
        fontSize: '12px',
        padding: '20mm',
        boxSizing: 'border-box',
      }}
    >
      {/* Letterhead */}
      <div style={{ textAlign: 'center', marginBottom: '16px', borderBottom: '2px solid #000', paddingBottom: '8px' }}>
        <div style={{ fontSize: '18px', fontWeight: 'bold' }}>{companyName}</div>
        <div>{companyAddress}</div>
        {companyPhone && <div>Telp: {companyPhone}</div>}
      </div>

      {/* Invoice header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '16px' }}>
        <div>
          <div><strong>Kepada:</strong></div>
          <div>{customerName}</div>
          {customerAddress && <div>{customerAddress}</div>}
        </div>
        <div style={{ textAlign: 'right' }}>
          <div><strong>FAKTUR</strong></div>
          <div>No: {invoiceNumber}</div>
          <div>Tanggal: {formatDate(saleDate)}</div>
          {salesmanName && <div>Salesman: {salesmanName}</div>}
        </div>
      </div>

      {/* Items table */}
      <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '16px' }}>
        <thead>
          <tr style={{ borderBottom: '1px solid #000' }}>
            <th style={{ textAlign: 'left', padding: '4px' }}>No</th>
            <th style={{ textAlign: 'left', padding: '4px' }}>Nama Barang</th>
            <th style={{ textAlign: 'right', padding: '4px' }}>Qty</th>
            <th style={{ textAlign: 'left', padding: '4px' }}>Satuan</th>
            <th style={{ textAlign: 'right', padding: '4px' }}>Harga</th>
            <th style={{ textAlign: 'right', padding: '4px' }}>Disc</th>
            <th style={{ textAlign: 'right', padding: '4px' }}>Total</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item, idx) => (
            <tr key={idx} style={{ borderBottom: '1px dotted #ccc' }}>
              <td style={{ padding: '4px' }}>{idx + 1}</td>
              <td style={{ padding: '4px' }}>{item.name}</td>
              <td style={{ textAlign: 'right', padding: '4px' }}>{item.qty}</td>
              <td style={{ padding: '4px' }}>{item.unit}</td>
              <td style={{ textAlign: 'right', padding: '4px' }}>{fmt(item.sellPrice)}</td>
              <td style={{ textAlign: 'right', padding: '4px' }}>{item.discount > 0 ? `${item.discount}%` : '-'}</td>
              <td style={{ textAlign: 'right', padding: '4px' }}>{fmt(item.lineTotal)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Totals */}
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '8px' }}>
        <div style={{ width: '250px' }}>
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
          <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 'bold', borderTop: '1px solid #000', paddingTop: '4px' }}>
            <span>Grand Total</span>
            <span>{fmt(grandTotal)}</span>
          </div>
        </div>
      </div>

      {/* Terbilang */}
      <div style={{ fontStyle: 'italic', marginBottom: '24px' }}>
        Terbilang: {terbilang(Math.floor(grandTotal))} rupiah
      </div>

      {/* Signatures */}
      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '40px' }}>
        <div style={{ textAlign: 'center', width: '150px' }}>
          <div>Hormat Kami,</div>
          <div style={{ marginTop: '60px', borderTop: '1px solid #000' }}>(                    )</div>
        </div>
        <div style={{ textAlign: 'center', width: '150px' }}>
          <div>Penerima,</div>
          <div style={{ marginTop: '60px', borderTop: '1px solid #000' }}>(                    )</div>
        </div>
      </div>
    </div>
  );
}
