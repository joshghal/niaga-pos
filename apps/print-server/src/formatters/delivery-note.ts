import { EscPosBuilder } from '../printer/esc-pos';
import { SaleData } from './thermal-80';

export function formatDeliveryNote(data: SaleData): string {
  const b = new EscPosBuilder();
  const W = 40;

  b.init()
    .align('center')
    .bold(true)
    .wide(true)
    .text(data.companyName)
    .newLine()
    .bold(false)
    .wide(false);

  if (data.companyAddress) {
    b.text(data.companyAddress).newLine();
  }

  b.bold(true).text('SURAT JALAN').newLine().bold(false);

  b.separator('=', W)
    .align('left')
    .twoColumn('No:', data.invoiceNumber, W)
    .twoColumn('Tanggal:', data.saleDate, W)
    .twoColumn('Kasir:', data.operator, W);

  if (data.salesman) b.twoColumn('Sales:', data.salesman, W);
  if (data.customerName) b.twoColumn('Pelanggan:', data.customerName, W);
  if (data.customerAddress) b.text(data.customerAddress).newLine();

  b.separator('-', W);

  // Items — no prices, only name, qty, unit
  for (const item of data.items) {
    const name =
      item.name.length > W ? item.name.substring(0, W) : item.name;
    b.text(name).newLine();
    b.text(`  ${item.qty} ${item.unit}`).newLine();
  }

  b.separator('-', W)
    .twoColumn('Total Item', String(data.items.length), W);

  if (data.notes) {
    b.newLine().text(data.notes).newLine();
  }

  b.separator('=', W)
    .align('center')
    .newLine(2)
    .twoColumn('Pengirim,', 'Penerima,', W)
    .newLine(3)
    .twoColumn('(..............)', '(..............)', W);

  b.cut();
  return b.build();
}
