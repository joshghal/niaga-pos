import { EscPosBuilder } from '../printer/esc-pos';

export interface SaleData {
  companyName: string;
  companyAddress?: string;
  invoiceNumber: string;
  saleDate: string;
  operator: string;
  salesman?: string;
  customerName?: string;
  customerAddress?: string;
  items: Array<{
    name: string;
    qty: number;
    unit: string;
    price: number;
    discount: number;
    subtotal: number;
  }>;
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  paid: number;
  change: number;
  paymentType: string;
  notes?: string;
  pointBalance?: number;
  footerNote1?: string;
  footerNote2?: string;
  customerCode?: string;
  dueDate?: string;
  downPayment?: number;
  cardNumber?: string;
  outstandingDebt?: number;
}

export function formatThermal80(data: SaleData): string {
  const b = new EscPosBuilder();
  const W = 40; // 80mm thermal = 40 chars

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

  b.separator('=', W)
    .align('left')
    .twoColumn('No:', data.invoiceNumber, W)
    .twoColumn('Tanggal:', data.saleDate, W)
    .twoColumn('Kasir:', data.operator, W);

  if (data.salesman) b.twoColumn('Sales:', data.salesman, W);
  if (data.customerName) b.twoColumn('Pelanggan:', data.customerName, W);
  if (data.customerAddress) b.text(data.customerAddress).newLine();

  b.separator('-', W);

  for (const item of data.items) {
    const name =
      item.name.length > W ? item.name.substring(0, W) : item.name;
    b.text(name).newLine();
    const qtyPrice = `  ${item.qty} ${item.unit} x ${formatCurrency(item.price)}`;
    const discStr = item.discount > 0 ? ` (${item.discount}%)` : '';
    b.twoColumn(qtyPrice + discStr, formatCurrency(item.subtotal), W);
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
    .twoColumn('Kembali', formatCurrency(data.change), W)
    .twoColumn('Pembayaran', data.paymentType, W);

  if (data.dueDate) {
    b.twoColumn('Jatuh Tempo', data.dueDate, W);
  }
  if (data.downPayment !== undefined && data.downPayment > 0) {
    b.twoColumn('DP', formatCurrency(data.downPayment), W);
  }
  if (data.cardNumber) {
    b.twoColumn('No Kartu', data.cardNumber, W);
  }
  if (data.outstandingDebt !== undefined) {
    b.twoColumn('Sisa Hutang', formatCurrency(data.outstandingDebt), W);
  }

  if (data.pointBalance !== undefined) {
    b.separator('-', W).twoColumn('Saldo Poin', String(data.pointBalance), W);
  }

  if (data.notes) {
    b.newLine().text(data.notes).newLine();
  }

  b.separator('=', W).align('center');

  if (data.footerNote1) b.text(data.footerNote1).newLine();
  if (data.footerNote2) b.text(data.footerNote2).newLine();
  b.text('Terima kasih atas kunjungan Anda').newLine();

  b.cut();
  return b.build();
}

function formatCurrency(amount: number): string {
  return amount.toLocaleString('id-ID');
}
