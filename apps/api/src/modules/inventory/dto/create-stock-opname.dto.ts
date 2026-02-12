import {
  IsArray,
  IsDateString,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class StockOpnameItemDto {
  @IsString()
  @IsNotEmpty()
  productId!: string;

  @IsNumber()
  physicalCount!: number;
}

export class CreateStockOpnameDto {
  @IsOptional()
  @IsDateString()
  opnameDate?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => StockOpnameItemDto)
  items!: StockOpnameItemDto[];
}
