'use client';

interface DeliveryItem {
  name: string;
  qty: number;
  unit: string;
}

interface DeliveryNoteProps {
  companyName: string;
  companyAddress: string;
  invoiceNumber: string;
  saleDate: string;
  customerName: string;
  customerAddress?: string;
  salesmanName?: string;
  items: DeliveryItem[];
  note?: string;
}

function formatDate(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function DeliveryNote({
  companyName,
  companyAddress,
  invoiceNumber,
  saleDate,
  customerName,
  customerAddress,
  salesmanName,
  items,
  note,
}: DeliveryNoteProps) {
  return (
    <div
      data-receipt
      style={{ width: '302px', fontFamily: 'monospace', fontSize: '12px', padding: '8px' }}
    >
      <div style={{ textAlign: 'center', marginBottom: '8px' }}>
        <div style={{ fontWeight: 'bold', fontSize: '14px' }}>{companyName}</div>
        <div>{companyAddress}</div>
        <div style={{ fontWeight: 'bold' }}>SURAT JALAN</div>
      </div>

      <div style={{ borderTop: '1px dashed #000', marginBottom: '4px' }} />

      <div style={{ marginBottom: '4px' }}>
        <div>No: {invoiceNumber}</div>
        <div>Tgl: {formatDate(saleDate)}</div>
        <div>Pelanggan: {customerName}</div>
        {customerAddress && <div>{customerAddress}</div>}
        {salesmanName && <div>Sales: {salesmanName}</div>}
      </div>

      <div style={{ borderTop: '1px dashed #000', marginBottom: '4px' }} />

      {/* Items -- NO PRICES */}
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <tbody>
          {items.map((item, idx) => (
            <tr key={idx}>
              <td>{item.name}</td>
              <td style={{ textAlign: 'right' }}>
                {item.qty} {item.unit}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {note && (
        <div style={{ marginTop: '8px', fontSize: '11px' }}>Catatan: {note}</div>
      )}

      <div style={{ marginTop: '24px', display: 'flex', justifyContent: 'space-between' }}>
        <div style={{ textAlign: 'center' }}>
          <div>Pengirim</div>
          <div style={{ marginTop: '32px', borderTop: '1px solid #000', width: '80px' }} />
        </div>
        <div style={{ textAlign: 'center' }}>
          <div>Penerima</div>
          <div style={{ marginTop: '32px', borderTop: '1px solid #000', width: '80px' }} />
        </div>
      </div>
    </div>
  );
}
