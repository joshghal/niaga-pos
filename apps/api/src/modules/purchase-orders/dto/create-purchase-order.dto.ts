import {
  IsString,
  IsOptional,
  IsDateString,
  IsUUID,
  IsArray,
  ValidateNested,
  IsNumber,
  ArrayMinSize,
} from 'class-validator';
import { Type } from 'class-transformer';

export class PurchaseOrderItemDto {
  @IsUUID('4', { message: 'productId harus UUID valid' })
  productId!: string;

  @IsNumber({}, { message: 'quantity harus berupa angka' })
  quantity!: number;

  @IsNumber({}, { message: 'unitPrice harus berupa angka' })
  unitPrice!: number;
}

export class CreatePurchaseOrderDto {
  @IsDateString({}, { message: 'orderDate harus berupa tanggal valid' })
  orderDate!: string;

  @IsUUID('4', { message: 'supplierId harus UUID valid' })
  supplierId!: string;

  @IsString()
  @IsOptional()
  notes?: string;

  @IsArray()
  @ArrayMinSize(1, { message: 'Minimal 1 item dalam pesanan' })
  @ValidateNested({ each: true })
  @Type(() => PurchaseOrderItemDto)
  items!: PurchaseOrderItemDto[];
}
