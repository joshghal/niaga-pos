import { EscPosBuilder } from '../printer/esc-pos';

export interface ReturnData {
  companyName: string;
  companyAddress?: string;
  returnNumber: string;
  returnDate: string;
  originalInvoice: string;
  customerName?: string;
  supplierName?: string;
  operator: string;
  returnType: 'sale' | 'purchase';
  items: Array<{
    name: string;
    qty: number;
    unit: string;
    price: number;
    subtotal: number;
    reason?: string;
  }>;
  total: number;
  notes?: string;
}

export function formatReturnReceipt(data: ReturnData): string {
  const b = new EscPosBuilder();
  const W = 40;

  const title =
    data.returnType === 'sale' ? 'NOTA RETUR JUAL' : 'NOTA RETUR BELI';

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

  for (const item of data.items) {
    const name =
      item.name.length > W ? item.name.substring(0, W) : item.name;
    b.text(name).newLine();
    const qtyPrice = `  ${item.qty} ${item.unit} x ${formatCurrency(item.price)}`;
    b.twoColumn(qtyPrice, formatCurrency(item.subtotal), W);
    if (item.reason) {
      b.text(`  Alasan: ${item.reason}`).newLine();
    }
  }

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
