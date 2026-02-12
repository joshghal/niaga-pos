import { IsOptional, IsInt, IsString, Min } from 'class-validator';

export class QueryPurchaseOrderDto {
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
  status?: string;

  @IsString()
  @IsOptional()
  supplierId?: string;
}
