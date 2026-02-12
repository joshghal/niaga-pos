import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsNumber,
  IsEnum,
  IsArray,
  ValidateNested,
  ValidateIf,
  Min,
  Max,
  MaxLength,
  IsDateString,
  IsBoolean,
} from 'class-validator';
import { Type } from 'class-transformer';
import { PaymentType } from '@prisma/client';

export class SaleItemDto {
  @IsString()
  @IsNotEmpty({ message: 'ID produk tidak boleh kosong' })
  productId!: string;

  @IsOptional()
  @IsNumber({}, { message: 'Harga jual harus berupa angka' })
  @Min(0)
  sellPrice?: number;

  @IsNumber({}, { message: 'Jumlah harus berupa angka' })
  @Min(0.0001, { message: 'Jumlah harus lebih dari 0' })
  quantity!: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  discountPct?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(11)
  taxPct?: number;

  @IsOptional()
  @IsBoolean()
  isPromo?: boolean;

  @IsOptional()
  @IsBoolean()
  ignoreMinPrice?: boolean;
}

export class CreateSaleDto {
  @IsDateString(
    {},
    { message: 'Tanggal penjualan harus berupa tanggal valid' },
  )
  saleDate!: string;

  @IsEnum(PaymentType, {
    message:
      'Tipe pembayaran harus tunai, kredit, credit_card, debit_card, atau transfer',
  })
  paymentType!: PaymentType;

  @IsOptional()
  @IsString()
  customerId?: string;

  @IsOptional()
  @IsString()
  salesmanId?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  downPayment?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  taxRate?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  discount?: number;

  @IsOptional()
  @IsDateString()
  dueDate?: string;

  @ValidateIf((o) => ['credit_card', 'debit_card'].includes(o.paymentType))
  @IsNotEmpty({ message: 'Nomor kartu wajib diisi untuk pembayaran kartu' })
  @IsString()
  @MaxLength(100)
  cardNumber?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  bankName?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  totalPaid?: number;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  notes?: string;

  @IsOptional()
  @IsBoolean()
  consolidateAr?: boolean;

  @IsOptional()
  @IsBoolean()
  useDeposit?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(0)
  operatorCommission?: number; // DEV-009: Operator commission amount

  @IsArray({ message: 'Detail penjualan harus berupa array' })
  @ValidateNested({ each: true })
  @Type(() => SaleItemDto)
  items!: SaleItemDto[];
}
