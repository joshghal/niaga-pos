import {
  IsString,
  IsNotEmpty,
  IsNumber,
  IsBoolean,
  IsDateString,
  IsOptional,
} from 'class-validator';

export class CreateStockAdjustmentDto {
  @IsDateString({}, { message: 'Tanggal penyesuaian harus berupa tanggal valid' })
  adjustmentDate!: string;

  @IsString()
  @IsNotEmpty({ message: 'ID produk tidak boleh kosong' })
  productId!: string;

  @IsNumber({}, { message: 'Stok aktual harus berupa angka' })
  actualStock!: number;

  @IsOptional()
  @IsString()
  reason?: string;

  @IsOptional()
  @IsBoolean()
  createExpense?: boolean;
}
