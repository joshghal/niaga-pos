import { EscPosBuilder } from '../printer/esc-pos';

export interface CashierDepositData {
  companyName: string;
  companyAddress?: string;
  receiptNumber: string;
  depositDate: string;
  cashierName: string;
  shiftStart: string;
  shiftEnd: string;
  totalCash: number;
  totalCard: number;
  totalTransfer: number;
  totalSales: number;
  depositAmount: number;
  difference: number;
  operator: string;
}

export function formatCashierDeposit(data: CashierDepositData): string {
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

  b.bold(true).text('STRUK SETOR KASIR').newLine().bold(false);

  b.separator('=', W)
    .align('left')
    .twoColumn('No:', data.receiptNumber, W)
    .twoColumn('Tanggal:', data.depositDate, W)
    .twoColumn('Kasir:', data.cashierName, W)
    .twoColumn('Shift Mulai:', data.shiftStart, W)
    .twoColumn('Shift Selesai:', data.shiftEnd, W)
    .twoColumn('Operator:', data.operator, W);

  b.separator('-', W)
    .twoColumn('Tunai', formatCurrency(data.totalCash), W)
    .twoColumn('Kartu', formatCurrency(data.totalCard), W)
    .twoColumn('Transfer', formatCurrency(data.totalTransfer), W)
    .separator('-', W)
    .bold(true)
    .twoColumn('Total Penjualan', formatCurrency(data.totalSales), W)
    .bold(false)
    .twoColumn('Jumlah Setor', formatCurrency(data.depositAmount), W)
    .twoColumn('Selisih', formatCurrency(data.difference), W);

  b.separator('=', W);

  b.cut();
  return b.build();
}

function formatCurrency(amount: number): string {
  return amount.toLocaleString('id-ID');
}
