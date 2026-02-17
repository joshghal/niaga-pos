import { EscPosBuilder } from '../printer/esc-pos';

export interface PurchaseOrderData {
  companyName: string;
  companyAddress?: string;
  poNumber: string;
  orderDate: string;
  supplierName: string;
  supplierAddress?: string;
  items: Array<{
    name: string;
    qty: number;
    unit: string;
    price: number;
    subtotal: number;
  }>;
  subtotal: number;
  tax: number;
  total: number;
  notes?: string;
  operator: string;
}

export function formatPurchaseOrder(data: PurchaseOrderData): string {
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

  b.bold(true).text('NOTA PESANAN / PURCHASE ORDER').newLine().bold(false);

  b.separator('=', W)
    .align('left')
    .twoColumn('No:', data.poNumber, W)
    .twoColumn('Tanggal:', data.orderDate, W)
    .twoColumn('Supplier:', data.supplierName, W);

  if (data.supplierAddress) {
    b.text(data.supplierAddress).newLine();
  }

  b.twoColumn('Operator:', data.operator, W);

  b.separator('-', W);

  for (const item of data.items) {
    const name =
      item.name.length > W ? item.name.substring(0, W) : item.name;
    b.text(name).newLine();
    const qtyPrice = `  ${item.qty} ${item.unit} x ${formatCurrency(item.price)}`;
    b.twoColumn(qtyPrice, formatCurrency(item.subtotal), W);
  }

  b.separator('-', W)
    .twoColumn('Subtotal', formatCurrency(data.subtotal), W);

  if (data.tax > 0) {
    b.twoColumn('PPN', formatCurrency(data.tax), W);
  }

  b.bold(true)
    .twoColumn('TOTAL', formatCurrency(data.total), W)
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
