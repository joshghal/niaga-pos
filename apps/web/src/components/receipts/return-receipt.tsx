'use client';

interface ReturnItem {
  name: string;
  qty: number;
  unit: string;
  sellPrice: number;
  lineTotal: number;
}

interface ReturnReceiptProps {
  companyName: string;
  companyAddress: string;
  returnNumber: string;
  returnDate: string;
  customerName: string;
  customerAddress?: string;
  originalInvoiceNumber: string;
  items: ReturnItem[];
  totalReturnValue: number;
  cashierName?: string;
  reason?: string;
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

export function ReturnReceipt({
  companyName,
  companyAddress,
  returnNumber,
  returnDate,
  customerName,
  customerAddress,
  originalInvoiceNumber,
  items,
  totalReturnValue,
  cashierName,
  reason,
}: ReturnReceiptProps) {
  return (
    <div
      data-receipt
      style={{ width: '302px', fontFamily: 'monospace', fontSize: '12px', padding: '8px' }}
    >
      {/* Header */}
      <div style={{ textAlign: 'center', marginBottom: '8px' }}>
        <div style={{ fontWeight: 'bold', fontSize: '14px' }}>{companyName}</div>
        <div>{companyAddress}</div>
        <div style={{ fontWeight: 'bold' }}>RETUR PENJUALAN</div>
      </div>

      <div style={{ borderTop: '1px dashed #000', marginBottom: '4px' }} />

      {/* Return info */}
      <div style={{ marginBottom: '4px' }}>
        <div>No: {returnNumber}</div>
        <div>Tgl: {formatDate(returnDate)}</div>
        <div>Faktur Asli: {originalInvoiceNumber}</div>
        <div>Pelanggan: {customerName}</div>
        {customerAddress && <div>{customerAddress}</div>}
        {cashierName && <div>Kasir: {cashierName}</div>}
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

      {/* Total */}
      <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 'bold' }}>
        <span>TOTAL RETUR</span>
        <span>{fmt(totalReturnValue)}</span>
      </div>

      {reason && <div style={{ fontSize: '11px' }}>Alasan: {reason}</div>}
    </div>
  );
}
