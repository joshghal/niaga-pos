import {
  IsString,
  IsOptional,
  IsNumber,
  IsDateString,
  IsBoolean,
  IsUUID,
  IsInt,
  IsIn,
} from 'class-validator';

export class CreatePromotionDto {
  @IsString()
  @IsIn(['percentage_discount', 'fixed_price', 'buy_x_get_y'], {
    message: 'promoType harus salah satu: percentage_discount, fixed_price, buy_x_get_y',
  })
  promoType!: string;

  @IsUUID('4', { message: 'productId harus UUID valid' })
  @IsOptional()
  productId?: string;

  @IsInt({ message: 'categoryId harus berupa angka' })
  @IsOptional()
  categoryId?: number;

  @IsNumber({}, { message: 'discountPct harus berupa angka' })
  @IsOptional()
  discountPct?: number;

  @IsNumber({}, { message: 'fixedPrice harus berupa angka' })
  @IsOptional()
  fixedPrice?: number;

  @IsInt({ message: 'buyQty harus berupa angka' })
  @IsOptional()
  buyQty?: number;

  @IsInt({ message: 'getQty harus berupa angka' })
  @IsOptional()
  getQty?: number;

  @IsNumber({}, { message: 'pointValue harus berupa angka' })
  @IsOptional()
  pointValue?: number;

  @IsDateString({}, { message: 'startDate harus berupa tanggal valid' })
  startDate!: string;

  @IsDateString({}, { message: 'endDate harus berupa tanggal valid' })
  endDate!: string;

  @IsBoolean()
  @IsOptional()
  isActive?: boolean;

  @IsString()
  @IsOptional()
  description?: string;
}
