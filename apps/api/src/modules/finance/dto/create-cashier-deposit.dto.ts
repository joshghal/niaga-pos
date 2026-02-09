import { IsDateString, IsNumber, IsOptional, IsString, Min } from 'class-validator';

export class CreateCashierDepositDto {
  @IsDateString({}, { message: 'Tanggal setoran tidak valid' })
  depositDate!: string;

  @IsNumber({}, { message: 'Jumlah setoran harus berupa angka' })
  @Min(0.01, { message: 'Jumlah setoran harus lebih dari 0' })
  amount!: number;

  @IsOptional()
  @IsString()
  cashierName?: string;
}
