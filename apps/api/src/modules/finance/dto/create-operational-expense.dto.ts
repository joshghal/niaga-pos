import { IsBoolean, IsDateString, IsNumber, IsOptional, IsString, Min } from 'class-validator';

export class CreateOperationalExpenseDto {
  @IsDateString({}, { message: 'Tanggal biaya tidak valid' })
  expenseDate!: string;

  @IsString({ message: 'Deskripsi tidak boleh kosong' })
  description!: string;

  @IsNumber({}, { message: 'Jumlah harus berupa angka' })
  @Min(0.01, { message: 'Jumlah harus lebih dari 0' })
  amount!: number;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsBoolean({ message: 'createKasEntry harus berupa boolean' })
  createKasEntry?: boolean;
}
