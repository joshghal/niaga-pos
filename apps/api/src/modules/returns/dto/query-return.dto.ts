import { IsOptional, IsString, IsInt, IsIn, IsDateString, Min, Max } from 'class-validator';

/**
 * DTO for querying / filtering return lists.
 * All parameters are optional and passed as query strings.
 */
export class QueryReturnDto {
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
  @IsDateString({}, { message: 'dateFrom harus berupa tanggal valid' })
  dateFrom?: string;

  @IsOptional()
  @IsDateString({}, { message: 'dateTo harus berupa tanggal valid' })
  dateTo?: string;

  @IsOptional()
  @IsString({ message: 'sortBy harus berupa teks' })
  @IsIn(['returnNumber', 'returnDate', 'createdAt', 'quantity', 'returnValue'], {
    message: 'sortBy harus salah satu dari: returnNumber, returnDate, createdAt, quantity, returnValue',
  })
  sortBy?: string = 'createdAt';

  @IsOptional()
  @IsString({ message: 'sortOrder harus berupa teks' })
  @IsIn(['asc', 'desc'], { message: 'sortOrder harus asc atau desc' })
  sortOrder?: 'asc' | 'desc' = 'desc';
}
