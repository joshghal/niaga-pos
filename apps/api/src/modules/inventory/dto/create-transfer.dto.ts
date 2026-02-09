import {
  IsString,
  IsNotEmpty,
  IsDateString,
  IsArray,
  IsNumber,
  IsOptional,
  IsUUID,
  Min,
  ValidateNested,
  ArrayMinSize,
} from 'class-validator';
import { Type } from 'class-transformer';

export class TransferItemDto {
  @IsString()
  @IsNotEmpty({ message: 'ID produk tidak boleh kosong' })
  productId!: string;

  @IsNumber({}, { message: 'Jumlah harus berupa angka' })
  @Min(0.0001, { message: 'Jumlah harus lebih dari 0' })
  quantity!: number;
}

export class CreateTransferDto {
  @IsDateString({}, { message: 'Tanggal transfer harus berupa tanggal valid' })
  transferDate!: string;

  @IsOptional()
  @IsString()
  destination?: string;

  // DEV-INV-06: Transfer destination as branch customer reference
  // VB6 ref: FrmTransfer.frm:496-505 loads destinations from Pelanggan WHERE Cabang=True
  @IsOptional()
  @IsUUID('4', { message: 'ID pelanggan cabang tidak valid' })
  destinationCustomerId?: string;

  @IsArray({ message: 'Detail transfer harus berupa array' })
  @ArrayMinSize(1, { message: 'Detail transfer tidak boleh kosong' })
  @ValidateNested({ each: true })
  @Type(() => TransferItemDto)
  items!: TransferItemDto[];
}
