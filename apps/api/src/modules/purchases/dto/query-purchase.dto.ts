import { Transform } from 'class-transformer';
import {
  IsOptional,
  IsString,
  IsInt,
  IsIn,
  IsEnum,
  IsDateString,
  Min,
  Max,
} from 'class-validator';
import { PurchaseType, SettlementStatus } from '@prisma/client';

/**
 * DTO for querying / filtering the purchase list.
 * All parameters are optional and passed as query strings.
 */
export class QueryPurchaseDto {
  @IsOptional()
  @IsInt({ message: 'Page harus berupa angka bulat' })
  @Min(1, { message: 'Page minimal 1' })
  @Transform(({ value }) => (value !== undefined ? parseInt(value, 10) : value))
  page?: number = 1;

  @IsOptional()
  @IsInt({ message: 'Limit harus berupa angka bulat' })
  @Min(1, { message: 'Limit minimal 1' })
  @Max(200, { message: 'Limit maksimal 200' })
  @Transform(({ value }) => (value !== undefined ? parseInt(value, 10) : value))
  limit?: number = 20;

  @IsOptional()
  @IsString({ message: 'Search harus berupa teks' })
  search?: string;

  @IsOptional()
  @IsString({ message: 'supplierId harus berupa teks' })
  supplierId?: string;

  @IsOptional()
  @IsEnum(PurchaseType, {
    message: 'purchaseType harus salah satu dari: tunai, kredit, konversi',
  })
  purchaseType?: PurchaseType;

  @IsOptional()
  @IsEnum(SettlementStatus, {
    message: 'settlement harus salah satu dari: lunas, belum_lunas',
  })
  settlement?: SettlementStatus;

  @IsOptional()
  @IsDateString({}, { message: 'dateFrom harus berupa tanggal valid (ISO 8601)' })
  dateFrom?: string;

  @IsOptional()
  @IsDateString({}, { message: 'dateTo harus berupa tanggal valid (ISO 8601)' })
  dateTo?: string;

  @IsOptional()
  @IsString({ message: 'sortBy harus berupa teks' })
  @IsIn(['purchaseDate', 'invoiceNumber', 'total', 'createdAt'], {
    message: 'sortBy harus salah satu dari: purchaseDate, invoiceNumber, total, createdAt',
  })
  sortBy?: string = 'purchaseDate';

  @IsOptional()
  @IsString({ message: 'sortOrder harus berupa teks' })
  @IsIn(['asc', 'desc'], { message: 'sortOrder harus asc atau desc' })
  sortOrder?: 'asc' | 'desc' = 'desc';
}
