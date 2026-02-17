import { EscPosBuilder } from '../printer/esc-pos';
import { PurchaseData } from './purchase-receipt';

export function formatPurchaseInvoice(data: PurchaseData): string {
  const b = new EscPosBuilder();
  const W = 60;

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

  b.bold(true).text('FAKTUR PEMBELIAN').newLine().bold(false);

  b.separator('=', W)
    .align('left')
    .twoColumn('No:', data.invoiceNumber, W)
    .twoColumn('Tanggal:', data.purchaseDate, W)
    .twoColumn('Supplier:', data.supplierName, W);

  if (data.supplierCode) b.twoColumn('Kode:', data.supplierCode, W);
  b.twoColumn('Operator:', data.operator, W);

  b.separator('-', W);

  // Table header
  const hdrNo = 'No'.padEnd(4);
  const hdrNama = 'Nama Barang'.padEnd(20);
  const hdrQty = 'Qty'.padStart(5);
  const hdrSatuan = 'Satuan'.padEnd(7);
  const hdrHarga = 'Harga'.padStart(10);
  const hdrSubtotal = 'Subtotal'.padStart(10);
  b.bold(true)
    .text(`${hdrNo}${hdrNama}${hdrQty} ${hdrSatuan}${hdrHarga} ${hdrSubtotal}`)
    .newLine()
    .bold(false);
  b.separator('-', W);

  data.items.forEach((item, idx) => {
    const no = String(idx + 1).padEnd(4);
    const name =
      item.name.length > 20
        ? item.name.substring(0, 20)
        : item.name.padEnd(20);
    const qty = String(item.qty).padStart(5);
    const unit = item.unit.padEnd(7);
    const price = formatCurrency(item.price).padStart(10);
    const sub = formatCurrency(item.subtotal).padStart(10);
    b.text(`${no}${name}${qty} ${unit}${price} ${sub}`).newLine();
  });

  b.separator('-', W)
    .twoColumn('Subtotal', formatCurrency(data.subtotal), W);

  if (data.discount > 0) {
    b.twoColumn('Diskon', formatCurrency(data.discount), W);
  }
  if (data.tax > 0) {
    b.twoColumn('PPN', formatCurrency(data.tax), W);
  }

  b.bold(true)
    .twoColumn('TOTAL', formatCurrency(data.total), W)
    .bold(false)
    .twoColumn('Pembayaran', data.paymentType, W);

  if (data.notes) {
    b.newLine().text(data.notes).newLine();
  }

  b.separator('=', W);

  b.cut();
  return b.build();
}

function formatCurrency(amount: number): string {
  return amount.toLocaleString('id-ID');
}
