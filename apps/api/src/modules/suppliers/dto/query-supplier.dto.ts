import {
  IsOptional,
  IsString,
  IsInt,
  IsBoolean,
  IsIn,
  Min,
  Max,
} from 'class-validator';

/**
 * DTO for querying / filtering the supplier list.
 * All parameters are optional and passed as query strings.
 */
export class QuerySupplierDto {
  @IsOptional()
  @IsInt({ message: 'Page harus berupa angka bulat' })
  @Min(1, { message: 'Page minimal 1' })
  page?: number = 1;

  @IsOptional()
  @IsInt({ message: 'Limit harus berupa angka bulat' })
  @Min(1, { message: 'Limit minimal 1' })
  @Max(200, { message: 'Limit maksimal 200' })
  limit?: number = 20;

  /**
   * Search by supplier name or code (case-insensitive).
   * @example "PT Maju"
   */
  @IsOptional()
  @IsString({ message: 'Search harus berupa teks' })
  search?: string;

  /**
   * Filter by active status.
   * @example true
   */
  @IsOptional()
  @IsBoolean({ message: 'isActive harus berupa boolean' })
  isActive?: boolean;

  @IsOptional()
  @IsString({ message: 'sortBy harus berupa teks' })
  @IsIn(['name', 'code', 'createdAt', 'updatedAt'], {
    message: 'sortBy harus salah satu dari: name, code, createdAt, updatedAt',
  })
  sortBy?: string = 'name';

  @IsOptional()
  @IsString({ message: 'sortOrder harus berupa teks' })
  @IsIn(['asc', 'desc'], { message: 'sortOrder harus asc atau desc' })
  sortOrder?: 'asc' | 'desc' = 'asc';
}
