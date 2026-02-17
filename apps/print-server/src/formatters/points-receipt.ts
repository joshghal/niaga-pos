import { EscPosBuilder } from '../printer/esc-pos';

export interface PointsData {
  companyName: string;
  companyAddress?: string;
  receiptNumber: string;
  redeemDate: string;
  customerName: string;
  customerCode: string;
  pointsRedeemed: number;
  pointValue: number;
  discountAmount: number;
  previousPoints: number;
  remainingPoints: number;
  operator: string;
}

export function formatPointsReceipt(data: PointsData): string {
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

  b.bold(true).text('STRUK PENUKARAN POIN').newLine().bold(false);

  b.separator('=', W)
    .align('left')
    .twoColumn('No:', data.receiptNumber, W)
    .twoColumn('Tanggal:', data.redeemDate, W)
    .twoColumn('Pelanggan:', data.customerName, W)
    .twoColumn('Kode:', data.customerCode, W)
    .twoColumn('Operator:', data.operator, W);

  b.separator('-', W)
    .twoColumn('Poin Sebelum', String(data.previousPoints), W)
    .bold(true)
    .twoColumn('Poin Ditukar', String(data.pointsRedeemed), W)
    .bold(false)
    .twoColumn('Nilai per Poin', formatCurrency(data.pointValue), W)
    .twoColumn('Potongan', formatCurrency(data.discountAmount), W)
    .separator('-', W)
    .twoColumn('Sisa Poin', String(data.remainingPoints), W);

  b.separator('=', W);

  b.cut();
  return b.build();
}

function formatCurrency(amount: number): string {
  return amount.toLocaleString('id-ID');
}
