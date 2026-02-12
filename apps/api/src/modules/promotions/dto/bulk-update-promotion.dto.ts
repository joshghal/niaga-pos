import { IsArray, IsUUID, ValidateNested, IsNotEmpty } from 'class-validator';
import { Type } from 'class-transformer';
import { UpdatePromotionDto } from './update-promotion.dto';

export class BulkUpdatePromotionDto {
  @IsArray()
  @IsUUID('4', { each: true })
  @IsNotEmpty()
  ids!: string[];

  @ValidateNested()
  @Type(() => UpdatePromotionDto)
  @IsNotEmpty()
  updates!: UpdatePromotionDto;
}
