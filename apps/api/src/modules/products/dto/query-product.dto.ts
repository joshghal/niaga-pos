import { Transform } from 'class-transformer';
import { IsOptional, IsString, IsInt, IsBoolean, IsIn, Min, Max } from 'class-validator';

/**
 * DTO for querying / filtering the product list.
 * All parameters are optional and passed as query strings.
 */
export class QueryProductDto {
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
  @IsInt({ message: 'ID kategori harus berupa angka bulat' })
  categoryId?: number;

  @IsOptional()
  @Transform(({ obj, key }) => {
    const raw = obj[key];
    if (raw === 'true' || raw === true) return true;
    if (raw === 'false' || raw === false) return false;
    return raw;
  })
  @IsBoolean({ message: 'isActive harus berupa boolean' })
  isActive?: boolean;

  @IsOptional()
  @IsString({ message: 'sortBy harus berupa teks' })
  @IsIn(['name', 'code', 'createdAt', 'updatedAt', 'purchasePrice', 'costPrice', 'stockActual'], {
    message: 'sortBy harus salah satu dari: name, code, createdAt, updatedAt, purchasePrice, costPrice, stockActual',
  })
  sortBy?: string = 'createdAt';

  @IsOptional()
  @IsString({ message: 'sortOrder harus berupa teks' })
  @IsIn(['asc', 'desc'], { message: 'sortOrder harus asc atau desc' })
  sortOrder?: 'asc' | 'desc' = 'asc';
}
