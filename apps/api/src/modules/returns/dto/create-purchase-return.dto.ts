import { IsString, IsNotEmpty, IsNumber, IsDateString, IsOptional, Min } from 'class-validator';

export class CreatePurchaseReturnDto {
  @IsOptional()
  @IsString()
  purchaseHeaderId?: string;

  @IsDateString({}, { message: 'Tanggal retur harus berupa tanggal valid' })
  returnDate!: string;

  @IsString()
  @IsNotEmpty({ message: 'ID produk tidak boleh kosong' })
  productId!: string;

  @IsNumber({}, { message: 'Jumlah retur harus berupa angka' })
  @Min(0.0001, { message: 'Jumlah retur harus lebih dari 0' })
  quantity!: number;

  @IsOptional()
  @IsString()
  supplierId?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  purchasePrice?: number;
}
