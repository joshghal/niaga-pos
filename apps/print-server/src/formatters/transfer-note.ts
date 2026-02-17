import { EscPosBuilder } from '../printer/esc-pos';

export interface TransferData {
  companyName: string;
  companyAddress?: string;
  transferNumber: string;
  transferDate: string;
  fromWarehouse: string;
  toWarehouse: string;
  transferType: string;
  operator: string;
  items: Array<{
    name: string;
    qty: number;
    unit: string;
  }>;
  notes?: string;
}

export function formatTransferNote(data: TransferData): string {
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

  b.bold(true).text('NOTA TRANSFER STOK').newLine().bold(false);

  b.separator('=', W)
    .align('left')
    .twoColumn('No:', data.transferNumber, W)
    .twoColumn('Tanggal:', data.transferDate, W)
    .twoColumn('Dari:', data.fromWarehouse, W)
    .twoColumn('Ke:', data.toWarehouse, W)
    .twoColumn('Tipe:', data.transferType, W)
    .twoColumn('Operator:', data.operator, W);

  b.separator('-', W);

  for (const item of data.items) {
    const name =
      item.name.length > W ? item.name.substring(0, W) : item.name;
    b.text(name).newLine();
    b.text(`  ${item.qty} ${item.unit}`).newLine();
  }

  b.separator('-', W)
    .twoColumn('Total Item', String(data.items.length), W);

  if (data.notes) {
    b.newLine().text(data.notes).newLine();
  }

  b.separator('=', W);

  b.cut();
  return b.build();
}
