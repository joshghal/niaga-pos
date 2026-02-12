import { SaleData } from './thermal-80';

/**
 * Full A4 invoice format.
 * Generates plain text layout suitable for A4 printing.
 * In practice, browser/PDF printing handles A4 — this is a
 * text-based fallback for direct printing scenarios.
 */
export function formatFullA4(data: SaleData): string {
  const W = 80;
  const lines: string[] = [];

  lines.push('');
  lines.push(center(data.companyName.toUpperCase(), W));
  if (data.companyAddress) lines.push(center(data.companyAddress, W));
  lines.push('');
  lines.push(center('FAKTUR PENJUALAN', W));
  lines.push('='.repeat(W));

  lines.push(twoCols('No. Faktur  : ' + data.invoiceNumber, 'Tanggal : ' + data.saleDate, W));
  lines.push(twoCols('Kasir       : ' + data.operator, data.salesman ? 'Sales   : ' + data.salesman : '', W));
  if (data.customerName) {
    lines.push(twoCols('Pelanggan   : ' + data.customerName, '', W));
    if (data.customerAddress) {
      lines.push(twoCols('Alamat      : ' + data.customerAddress, '', W));
    }
  }

  lines.push('-'.repeat(W));

  // Header row
  lines.push(
    padRight('No', 4) +
      padRight('Nama Barang', 30) +
      padRight('Qty', 8) +
      padRight('Harga', 14) +
      padRight('Disc', 8) +
      padLeft('Subtotal', 14),
  );
  lines.push('-'.repeat(W));

  data.items.forEach((item, i) => {
    const discStr = item.discount > 0 ? `${item.discount}%` : '-';
    lines.push(
      padRight(String(i + 1), 4) +
        padRight(item.name.substring(0, 30), 30) +
        padRight(String(item.qty), 8) +
        padRight(formatCurrency(item.price), 14) +
        padRight(discStr, 8) +
        padLeft(formatCurrency(item.subtotal), 14),
    );
  });

  lines.push('-'.repeat(W));
  lines.push(padLeft('Subtotal : ' + formatCurrency(data.subtotal), W));
  if (data.discount > 0)
    lines.push(padLeft('Diskon   : ' + formatCurrency(data.discount), W));
  if (data.tax > 0)
    lines.push(padLeft('PPN      : ' + formatCurrency(data.tax), W));
  lines.push(padLeft('TOTAL    : ' + formatCurrency(data.total), W));
  lines.push('='.repeat(W));

  lines.push('');
  lines.push(
    twoCols('Pembayaran: ' + data.paymentType, 'Bayar   : ' + formatCurrency(data.paid), W),
  );
  lines.push(padLeft('Kembali : ' + formatCurrency(data.change), W));

  if (data.notes) {
    lines.push('');
    lines.push('Catatan: ' + data.notes);
  }

  lines.push('');
  lines.push('');

  // Signature blocks
  const sigBlock =
    padRight(center('Hormat Kami,', 30), 40) +
    padRight(center('Penerima,', 30), 40);
  lines.push(sigBlock);
  lines.push('');
  lines.push('');
  lines.push('');
  const nameBlock =
    padRight(center('(____________)', 30), 40) +
    padRight(center('(____________)', 30), 40);
  lines.push(nameBlock);

  return lines.join('\n') + '\n';
}

function center(text: string, width: number): string {
  const pad = Math.max(0, Math.floor((width - text.length) / 2));
  return ' '.repeat(pad) + text;
}

function twoCols(left: string, right: string, width: number): string {
  const space = Math.max(1, width - left.length - right.length);
  return left + ' '.repeat(space) + right;
}

function padRight(text: string, width: number): string {
  return text.length >= width
    ? text.substring(0, width)
    : text + ' '.repeat(width - text.length);
}

function padLeft(text: string, width: number): string {
  return text.length >= width
    ? text.substring(0, width)
    : ' '.repeat(width - text.length) + text;
}

function formatCurrency(amount: number): string {
  return amount.toLocaleString('id-ID');
}
