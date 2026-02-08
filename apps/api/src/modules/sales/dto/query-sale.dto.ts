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
import { PaymentType, SettlementStatus } from '@prisma/client';

/**
 * DTO for querying / filtering the sales list.
 * All parameters are optional and passed as query strings.
 */
export class QuerySaleDto {
  @IsOptional()
  @IsInt({ message: 'Page harus berupa angka bulat' })
  @Min(1, { message: 'Page minimal 1' })
  page?: number = 1;

  @IsOptional()
  @IsInt({ message: 'Limit harus berupa angka bulat' })
  @Min(1, { message: 'Limit minimal 1' })
  @Max(200, { message: 'Limit maksimal 200' })
  limit?: number = 20;

  @IsOptional()
  @IsString({ message: 'Search harus berupa teks' })
  search?: string;

  @IsOptional()
  @IsString({ message: 'Customer ID harus berupa teks' })
  customerId?: string;

  @IsOptional()
  @IsString({ message: 'Salesman ID harus berupa teks' })
  salesmanId?: string;

  @IsOptional()
  @IsEnum(PaymentType, {
    message:
      'Tipe pembayaran harus tunai, kredit, credit_card, debit_card, atau transfer',
  })
  paymentType?: PaymentType;

  @IsOptional()
  @IsEnum(SettlementStatus, {
    message: 'Settlement harus lunas atau belum_lunas',
  })
  settlement?: SettlementStatus;

  @IsOptional()
  @IsDateString({}, { message: 'dateFrom harus berupa tanggal valid' })
  dateFrom?: string;

  @IsOptional()
  @IsDateString({}, { message: 'dateTo harus berupa tanggal valid' })
  dateTo?: string;

  @IsOptional()
  @IsString({ message: 'sortBy harus berupa teks' })
  @IsIn(['saleDate', 'invoiceNumber', 'total', 'createdAt'], {
    message:
      'sortBy harus salah satu dari: saleDate, invoiceNumber, total, createdAt',
  })
  sortBy?: string = 'saleDate';

  @IsOptional()
  @IsString({ message: 'sortOrder harus berupa teks' })
  @IsIn(['asc', 'desc'], { message: 'sortOrder harus asc atau desc' })
  sortOrder?: 'asc' | 'desc' = 'desc';
}
