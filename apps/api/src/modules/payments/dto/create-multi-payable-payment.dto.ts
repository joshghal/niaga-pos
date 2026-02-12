import { IsArray, IsBoolean, IsDateString, IsNumber, IsOptional, IsString, IsUUID, Min, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

export class PayableAllocationDto {
  @IsUUID('4', { message: 'ID faktur pembelian tidak valid' })
  purchaseHeaderId!: string;

  @IsNumber({}, { message: 'Jumlah pembayaran harus berupa angka' })
  @Min(0.01, { message: 'Jumlah pembayaran harus lebih dari 0' })
  amount!: number;
}

export class CreateMultiPayablePaymentDto {
  @IsDateString({}, { message: 'Tanggal pembayaran tidak valid' })
  paymentDate!: string;

  @IsOptional()
  @IsString()
  paymentMethod?: string;

  @IsOptional()
  @IsBoolean()
  createKasEntry?: boolean;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PayableAllocationDto)
  allocations!: PayableAllocationDto[];
}
