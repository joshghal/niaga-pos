import {
  IsOptional,
  IsUUID,
  IsInt,
  IsString,
  IsIn,
  IsBoolean,
} from 'class-validator';

export class ReorderSuggestionDto {
  @IsOptional()
  @IsUUID()
  supplierId?: string;

  @IsOptional()
  @IsInt()
  categoryId?: number;

  @IsOptional()
  @IsBoolean()
  showAll?: boolean;
}

export class ReorderCalculateDto {
  @IsIn(['stockMax', 'movement'])
  method!: 'stockMax' | 'movement';

  @IsOptional()
  @IsString()
  dateFrom?: string;

  @IsOptional()
  @IsString()
  dateTo?: string;

  @IsOptional()
  @IsUUID()
  supplierId?: string;

  @IsOptional()
  @IsInt()
  categoryId?: number;

  @IsOptional()
  @IsBoolean()
  showAll?: boolean;
}

export class ReorderMovementDto {
  @IsString()
  dateFrom!: string;

  @IsString()
  dateTo!: string;

  @IsOptional()
  @IsUUID()
  supplierId?: string;

  @IsOptional()
  @IsInt()
  categoryId?: number;

  @IsOptional()
  @IsBoolean()
  showAll?: boolean;
}

export class ReorderHistoryDto {
  @IsString()
  dateFrom!: string;

  @IsString()
  dateTo!: string;
}
