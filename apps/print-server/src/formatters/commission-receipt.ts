import { EscPosBuilder } from '../printer/esc-pos';

export interface CommissionData {
  companyName: string;
  companyAddress?: string;
  receiptNumber: string;
  paymentDate: string;
  salesmanName: string;
  salesmanCode: string;
  periodFrom: string;
  periodTo: string;
  totalSales: number;
  commissionRate: number;
  commissionAmount: number;
  operator: string;
  notes?: string;
}

export function formatCommissionReceipt(data: CommissionData): string {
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

  b.bold(true).text('KWITANSI KOMISI SALESMAN').newLine().bold(false);

  b.separator('=', W)
    .align('left')
    .twoColumn('No:', data.receiptNumber, W)
    .twoColumn('Tanggal:', data.paymentDate, W)
    .twoColumn('Salesman:', data.salesmanName, W)
    .twoColumn('Kode:', data.salesmanCode, W)
    .twoColumn('Operator:', data.operator, W);

  b.separator('-', W)
    .twoColumn('Periode', `${data.periodFrom} - ${data.periodTo}`, W)
    .twoColumn('Total Penjualan', formatCurrency(data.totalSales), W)
    .twoColumn('Tarif Komisi', `${data.commissionRate}%`, W)
    .separator('-', W)
    .bold(true)
    .twoColumn('KOMISI', formatCurrency(data.commissionAmount), W)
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
