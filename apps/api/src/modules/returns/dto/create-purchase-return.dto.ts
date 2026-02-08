import { IsString, IsNotEmpty, IsNumber, IsDateString, Min } from 'class-validator';

export class CreatePurchaseReturnDto {
  @IsString()
  @IsNotEmpty({ message: 'ID faktur pembelian tidak boleh kosong' })
  purchaseHeaderId!: string;

  @IsDateString({}, { message: 'Tanggal retur harus berupa tanggal valid' })
  returnDate!: string;

  @IsString()
  @IsNotEmpty({ message: 'ID produk tidak boleh kosong' })
  productId!: string;

  @IsNumber({}, { message: 'Jumlah retur harus berupa angka' })
  @Min(0.0001, { message: 'Jumlah retur harus lebih dari 0' })
  quantity!: number;
}
