import {
  IsArray,
  IsNotEmpty,
  IsNumber,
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
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => StockOpnameItemDto)
  items!: StockOpnameItemDto[];
}
