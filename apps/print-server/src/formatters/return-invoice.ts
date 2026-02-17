import { EscPosBuilder } from '../printer/esc-pos';
import { ReturnData } from './return-receipt';

export function formatReturnInvoice(data: ReturnData): string {
  const b = new EscPosBuilder();
  const W = 60;

  const title =
    data.returnType === 'sale' ? 'BUKTI RETUR JUAL' : 'BUKTI RETUR BELI';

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

  b.bold(true).text(title).newLine().bold(false);

  b.separator('=', W)
    .align('left')
    .twoColumn('No:', data.returnNumber, W)
    .twoColumn('Tanggal:', data.returnDate, W)
    .twoColumn('Faktur Asal:', data.originalInvoice, W);

  if (data.customerName) b.twoColumn('Pelanggan:', data.customerName, W);
  if (data.supplierName) b.twoColumn('Supplier:', data.supplierName, W);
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
    if (item.reason) {
      b.text(`    Alasan: ${item.reason}`).newLine();
    }
  });

  b.separator('-', W)
    .bold(true)
    .twoColumn('TOTAL RETUR', formatCurrency(data.total), W)
    .bold(false);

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
