import { IsBoolean, IsDateString, IsNumber, IsOptional, IsUUID, Min } from 'class-validator';

export class CreateCommissionPaymentDto {
  @IsDateString({}, { message: 'Tanggal pembayaran tidak valid' })
  paymentDate!: string;

  @IsUUID('4', { message: 'ID salesman tidak valid' })
  salesmanId!: string;

  @IsOptional()
  @IsUUID('4', { message: 'ID faktur penjualan tidak valid' })
  saleHeaderId?: string;

  @IsNumber({}, { message: 'Jumlah harus berupa angka' })
  @Min(0.01, { message: 'Jumlah harus lebih dari 0' })
  amount!: number;

  @IsOptional()
  @IsBoolean({ message: 'createKasEntry harus berupa boolean' })
  createKasEntry?: boolean;
}
