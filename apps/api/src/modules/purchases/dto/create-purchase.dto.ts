import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsNumber,
  IsEnum,
  IsArray,
  IsBoolean,
  ValidateNested,
  Min,
  Max,
  MaxLength,
  IsDateString,
} from 'class-validator';
import { Type } from 'class-transformer';
import { PurchaseType } from '@prisma/client';

export class PurchaseDetailPriceDto {
  @IsNumber()
  @Min(1)
  @Max(5)
  priceLevel!: number;

  @IsNumber()
  @Min(0)
  sellPrice!: number;
}

export class PurchaseDetailDto {
  @IsString()
  @IsNotEmpty({ message: 'ID produk tidak boleh kosong' })
  productId!: string;

  @IsNumber({}, { message: 'Harga beli harus berupa angka' })
  @Min(0)
  purchasePrice!: number;

  @IsNumber({}, { message: 'Jumlah harus berupa angka' })
  @Min(0.0001, { message: 'Jumlah harus lebih dari 0' })
  quantity!: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  discount1?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  discount2?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  discount3?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  discount4?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  taxPct?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  sellPrice?: number;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PurchaseDetailPriceDto)
  sellPrices?: PurchaseDetailPriceDto[];
}

export class CreatePurchaseDto {
  @IsOptional()
  @IsString()
  @MaxLength(50)
  invoiceNumber?: string;

  @IsDateString({}, { message: 'Tanggal pembelian harus berupa tanggal valid' })
  purchaseDate!: string;

  @IsString()
  @IsNotEmpty({ message: 'ID supplier tidak boleh kosong' })
  supplierId!: string;

  @IsEnum(PurchaseType, { message: 'Tipe pembelian harus tunai, kredit, atau konversi' })
  purchaseType!: PurchaseType;

  @IsOptional()
  @IsNumber()
  @Min(0)
  downPayment?: number;

  /**
   * @deprecated VB6 always stores header PPN as 0 for purchases (FrmPembelian line 2843).
   * Kept for backward compatibility but ignored in calculations.
   */
  @IsOptional()
  @IsNumber()
  @Min(0)
  taxRate?: number;

  /**
   * @deprecated VB6 has no header-level discount for purchases.
   * Kept for backward compatibility but ignored in calculations.
   */
  @IsOptional()
  @IsNumber()
  @Min(0)
  discount?: number;

  @IsOptional()
  @IsDateString()
  dueDate?: string;

  @IsOptional()
  @IsString()
  taxInvoiceNo?: string;

  @IsOptional()
  @IsBoolean()
  createKasEntry?: boolean;

  @IsOptional()
  @IsBoolean()
  isValidation?: boolean;

  @IsArray({ message: 'Detail pembelian harus berupa array' })
  @ValidateNested({ each: true })
  @Type(() => PurchaseDetailDto)
  details!: PurchaseDetailDto[];
}
