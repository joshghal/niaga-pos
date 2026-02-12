import { IsArray, IsDateString, IsNumber, IsOptional, IsString, IsUUID, Min, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

export class ReceivableAllocationDto {
  @IsUUID('4', { message: 'ID faktur penjualan tidak valid' })
  saleHeaderId!: string;

  @IsNumber({}, { message: 'Jumlah pembayaran harus berupa angka' })
  @Min(0.01, { message: 'Jumlah pembayaran harus lebih dari 0' })
  amount!: number;
}

export class CreateMultiReceivablePaymentDto {
  @IsDateString({}, { message: 'Tanggal pembayaran tidak valid' })
  paymentDate!: string;

  @IsOptional()
  @IsString()
  paymentMethod?: string;

  @IsOptional()
  @IsString()
  bankName?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ReceivableAllocationDto)
  allocations!: ReceivableAllocationDto[];
}
