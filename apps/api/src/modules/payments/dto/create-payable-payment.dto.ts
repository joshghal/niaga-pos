import { IsBoolean, IsDateString, IsNumber, IsOptional, IsString, IsUUID, Min } from 'class-validator';

export class CreatePayablePaymentDto {
  @IsUUID('4', { message: 'ID faktur pembelian tidak valid' })
  purchaseHeaderId!: string;

  @IsDateString({}, { message: 'Tanggal pembayaran tidak valid' })
  paymentDate!: string;

  @IsNumber({}, { message: 'Jumlah pembayaran harus berupa angka' })
  @Min(0.01, { message: 'Jumlah pembayaran harus lebih dari 0' })
  amount!: number;

  @IsOptional()
  @IsString({ message: 'Metode pembayaran harus berupa teks' })
  paymentMethod?: string;

  // VB6: FrmHutang.frm line 2381 — "Kas" checkbox, default checked
  @IsOptional()
  @IsBoolean()
  createKasEntry?: boolean;
}
