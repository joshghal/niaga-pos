import { EscPosBuilder } from '../printer/esc-pos';

export interface KwitansiData {
  companyName: string;
  companyAddress?: string;
  receiptNumber: string;
  receiptDate: string;
  customerName?: string;
  supplierName?: string;
  type: 'receivable' | 'payable';
  invoiceNumber: string;
  invoiceTotal: number;
  paidAmount: number;
  remaining: number;
  paymentMethod: string;
  operator: string;
  notes?: string;
}

export function formatKwitansiPiutang(data: KwitansiData): string {
  const b = new EscPosBuilder();
  const W = 40;

  const title =
    data.type === 'receivable'
      ? 'KWITANSI PEMBAYARAN PIUTANG'
      : 'KWITANSI PEMBAYARAN HUTANG';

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
    .twoColumn('No:', data.receiptNumber, W)
    .twoColumn('Tanggal:', data.receiptDate, W);

  if (data.customerName) b.twoColumn('Pelanggan:', data.customerName, W);
  if (data.supplierName) b.twoColumn('Supplier:', data.supplierName, W);
  b.twoColumn('Operator:', data.operator, W);

  b.separator('-', W)
    .twoColumn('No. Faktur:', data.invoiceNumber, W)
    .twoColumn('Total Faktur', formatCurrency(data.invoiceTotal), W)
    .bold(true)
    .twoColumn('Jumlah Bayar', formatCurrency(data.paidAmount), W)
    .bold(false)
    .twoColumn('Sisa', formatCurrency(data.remaining), W)
    .twoColumn('Metode', data.paymentMethod, W);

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
