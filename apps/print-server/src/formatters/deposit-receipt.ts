import { EscPosBuilder } from '../printer/esc-pos';

export interface DepositData {
  companyName: string;
  companyAddress?: string;
  receiptNumber: string;
  depositDate: string;
  customerName: string;
  customerCode: string;
  amount: number;
  previousBalance: number;
  newBalance: number;
  operator: string;
  notes?: string;
}

export function formatDepositReceipt(data: DepositData): string {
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

  b.bold(true).text('STRUK DEPOSIT PELANGGAN').newLine().bold(false);

  b.separator('=', W)
    .align('left')
    .twoColumn('No:', data.receiptNumber, W)
    .twoColumn('Tanggal:', data.depositDate, W)
    .twoColumn('Pelanggan:', data.customerName, W)
    .twoColumn('Kode:', data.customerCode, W)
    .twoColumn('Operator:', data.operator, W);

  b.separator('-', W)
    .twoColumn('Saldo Sebelum', formatCurrency(data.previousBalance), W)
    .bold(true)
    .twoColumn('Jumlah Deposit', formatCurrency(data.amount), W)
    .bold(false)
    .twoColumn('Saldo Sesudah', formatCurrency(data.newBalance), W);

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
