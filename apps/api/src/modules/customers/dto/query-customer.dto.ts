import {
  IsOptional,
  IsString,
  IsBoolean,
  IsInt,
  IsIn,
  Min,
  Max,
} from 'class-validator';

/**
 * DTO for querying/filtering customers with pagination.
 * Used on GET /api/customers endpoint.
 */
export class QueryCustomerDto {
  @IsOptional()
  @IsInt({ message: 'Halaman harus berupa angka bulat' })
  @Min(1, { message: 'Halaman minimal 1' })
  page?: number = 1;

  @IsOptional()
  @IsInt({ message: 'Limit harus berupa angka bulat' })
  @Min(1, { message: 'Limit minimal 1' })
  @Max(100, { message: 'Limit maksimal 100' })
  limit?: number = 20;

  @IsOptional()
  @IsString({ message: 'Pencarian harus berupa teks' })
  search?: string;

  @IsOptional()
  @IsBoolean({ message: 'isActive harus berupa boolean' })
  isActive?: boolean;

  @IsOptional()
  @IsString({ message: 'sortBy harus berupa teks' })
  @IsIn(['code', 'name', 'joinDate', 'totalPurchases', 'outstandingAr', 'points', 'createdAt'], {
    message: 'sortBy harus salah satu dari: code, name, joinDate, totalPurchases, outstandingAr, points, createdAt',
  })
  sortBy?: string = 'name';

  @IsOptional()
  @IsString({ message: 'sortOrder harus berupa teks' })
  @IsIn(['asc', 'desc'], {
    message: 'sortOrder harus "asc" atau "desc"',
  })
  sortOrder?: 'asc' | 'desc' = 'asc';
}
