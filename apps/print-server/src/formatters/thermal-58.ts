import { EscPosBuilder } from '../printer/esc-pos';
import { SaleData } from './thermal-80';

export function formatThermal58(data: SaleData): string {
  const b = new EscPosBuilder();
  const W = 32; // 58mm thermal = 32 chars

  b.init()
    .align('center')
    .bold(true)
    .text(data.companyName)
    .newLine()
    .bold(false);

  if (data.companyAddress) {
    b.text(data.companyAddress).newLine();
  }

  b.separator('=', W)
    .align('left')
    .twoColumn('No:', data.invoiceNumber, W)
    .twoColumn('Tgl:', data.saleDate, W)
    .twoColumn('Kasir:', data.operator, W);

  if (data.salesman) b.twoColumn('Sales:', data.salesman, W);
  if (data.customerName) b.twoColumn('Plgn:', data.customerName, W);

  b.separator('-', W);

  for (const item of data.items) {
    const name =
      item.name.length > W ? item.name.substring(0, W) : item.name;
    b.text(name).newLine();
    const qtyPrice = `  ${item.qty}x${formatCurrency(item.price)}`;
    b.twoColumn(qtyPrice, formatCurrency(item.subtotal), W);
  }

  b.separator('-', W).twoColumn('Subtotal', formatCurrency(data.subtotal), W);

  if (data.discount > 0) {
    b.twoColumn('Diskon', formatCurrency(data.discount), W);
  }
  if (data.tax > 0) {
    b.twoColumn('PPN', formatCurrency(data.tax), W);
  }

  b.bold(true)
    .twoColumn('TOTAL', formatCurrency(data.total), W)
    .bold(false)
    .twoColumn('Bayar', formatCurrency(data.paid), W)
    .twoColumn('Kembali', formatCurrency(data.change), W);

  b.separator('=', W)
    .align('center')
    .text('Terima kasih')
    .newLine();

  b.cut();
  return b.build();
}

function formatCurrency(amount: number): string {
  return amount.toLocaleString('id-ID');
}
