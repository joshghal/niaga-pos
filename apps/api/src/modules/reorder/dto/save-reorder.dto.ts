import {
  IsArray,
  IsNumber,
  IsUUID,
  ValidateNested,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';

export class SaveReorderItemDto {
  @IsUUID()
  productId!: string;

  @IsNumber()
  @Min(0)
  orderQty!: number;

  @IsNumber()
  @Min(0)
  purchasePrice!: number;
}

export class SaveReorderDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SaveReorderItemDto)
  items!: SaveReorderItemDto[];
}
