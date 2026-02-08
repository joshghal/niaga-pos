import { IsOptional, IsString, IsInt, IsBoolean, IsIn, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';

/**
 * DTO for querying / filtering the salesman list.
 * All parameters are optional and passed as query strings.
 */
export class QuerySalesmanDto {
  /**
   * Page number (1-indexed).
   * @example 1
   */
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Page harus berupa angka bulat' })
  @Min(1, { message: 'Page minimal 1' })
  page?: number = 1;

  /**
   * Number of items per page.
   * @example 20
   */
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Limit harus berupa angka bulat' })
  @Min(1, { message: 'Limit minimal 1' })
  @Max(200, { message: 'Limit maksimal 200' })
  limit?: number = 20;

  /**
   * Search term (searches across code and name).
   * @example "Ahmad"
   */
  @IsOptional()
  @IsString({ message: 'Search harus berupa teks' })
  search?: string;

  /**
   * Filter by active status.
   * @example true
   */
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean({ message: 'isActive harus berupa boolean' })
  isActive?: boolean;

  /**
   * Sort field.
   * @example "name"
   */
  @IsOptional()
  @IsString({ message: 'sortBy harus berupa teks' })
  @IsIn(['code', 'name', 'createdAt'], {
    message: 'sortBy harus salah satu dari: code, name, createdAt',
  })
  sortBy?: string = 'name';

  /**
   * Sort direction.
   * @example "asc"
   */
  @IsOptional()
  @IsString({ message: 'sortOrder harus berupa teks' })
  @IsIn(['asc', 'desc'], { message: 'sortOrder harus asc atau desc' })
  sortOrder?: 'asc' | 'desc' = 'asc';
}
