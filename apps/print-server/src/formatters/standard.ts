import { SaleData } from './thermal-80';

/**
 * Standard dot-matrix invoice format.
 * Generates plain text suitable for dot-matrix or inkjet printers.
 * In practice, browser/PDF printing handles this format — this is a
 * text-based fallback for direct serial/USB printing.
 */
export function formatStandard(data: SaleData): string {
  const W = 60;
  const lines: string[] = [];

  lines.push(center(data.companyName, W));
  if (data.companyAddress) lines.push(center(data.companyAddress, W));
  lines.push('='.repeat(W));
  lines.push(twoCols('No. Faktur', data.invoiceNumber, W));
  lines.push(twoCols('Tanggal', data.saleDate, W));
  lines.push(twoCols('Kasir', data.operator, W));
  if (data.salesman) lines.push(twoCols('Salesman', data.salesman, W));
  if (data.customerName)
    lines.push(twoCols('Pelanggan', data.customerName, W));
  lines.push('-'.repeat(W));

  // Header row
  lines.push(
    padRight('Nama Barang', 24) +
      padRight('Qty', 6) +
      padRight('Harga', 12) +
      padLeft('Subtotal', 12),
  );
  lines.push('-'.repeat(W));

  for (const item of data.items) {
    lines.push(
      padRight(item.name.substring(0, 24), 24) +
        padRight(String(item.qty), 6) +
        padRight(formatCurrency(item.price), 12) +
        padLeft(formatCurrency(item.subtotal), 12),
    );
  }

  lines.push('-'.repeat(W));
  lines.push(twoCols('Subtotal', formatCurrency(data.subtotal), W));
  if (data.discount > 0)
    lines.push(twoCols('Diskon', formatCurrency(data.discount), W));
  if (data.tax > 0) lines.push(twoCols('PPN', formatCurrency(data.tax), W));
  lines.push(twoCols('TOTAL', formatCurrency(data.total), W));
  lines.push(twoCols('Bayar', formatCurrency(data.paid), W));
  lines.push(twoCols('Kembali', formatCurrency(data.change), W));
  lines.push('='.repeat(W));

  if (data.notes) lines.push(data.notes);
  lines.push(center('Terima kasih atas kunjungan Anda', W));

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
