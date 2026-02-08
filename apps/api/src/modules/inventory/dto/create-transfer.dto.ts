import {
  IsString,
  IsNotEmpty,
  IsDateString,
  IsArray,
  IsNumber,
  IsOptional,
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

  @IsArray({ message: 'Detail transfer harus berupa array' })
  @ArrayMinSize(1, { message: 'Detail transfer tidak boleh kosong' })
  @ValidateNested({ each: true })
  @Type(() => TransferItemDto)
  items!: TransferItemDto[];
}
