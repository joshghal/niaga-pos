import { IsDateString, IsNumber, IsOptional, IsString, IsUUID, Min } from 'class-validator';

export class CreateReceivablePaymentDto {
  @IsUUID('4', { message: 'ID faktur penjualan tidak valid' })
  saleHeaderId!: string;

  @IsDateString({}, { message: 'Tanggal pembayaran tidak valid' })
  paymentDate!: string;

  @IsNumber({}, { message: 'Jumlah pembayaran harus berupa angka' })
  @Min(0.01, { message: 'Jumlah pembayaran harus lebih dari 0' })
  amount!: number;

  @IsOptional()
  @IsString()
  paymentMethod?: string;

  @IsOptional()
  @IsString()
  bankName?: string;

  @IsOptional()
  @IsString()
  giroNumber?: string;

  @IsOptional()
  @IsDateString()
  giroDueDate?: string;
}
