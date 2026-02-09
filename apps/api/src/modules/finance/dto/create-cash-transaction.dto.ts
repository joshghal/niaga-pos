import { IsDateString, IsEnum, IsNumber, IsOptional, IsString, Min } from 'class-validator';
import { CashDirection } from '@prisma/client';

export class CreateCashTransactionDto {
  @IsDateString({}, { message: 'Tanggal transaksi tidak valid' })
  transactionDate!: string;

  @IsEnum(CashDirection, { message: 'Arah harus masuk atau keluar' })
  direction!: CashDirection;

  @IsNumber({}, { message: 'Jumlah harus berupa angka' })
  @Min(0.01, { message: 'Jumlah harus lebih dari 0' })
  amount!: number;

  @IsOptional()
  @IsString()
  description?: string;
}
