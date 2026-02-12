import { IsOptional, IsInt, IsString, Min } from 'class-validator';

export class QueryPromotionDto {
  @IsInt()
  @Min(1)
  @IsOptional()
  page?: number = 1;

  @IsInt()
  @Min(1)
  @IsOptional()
  limit?: number = 20;

  @IsString()
  @IsOptional()
  search?: string;

  @IsString()
  @IsOptional()
  promoType?: string;

  @IsString()
  @IsOptional()
  activeOnly?: string;
}
