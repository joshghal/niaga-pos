import { PartialType } from '@nestjs/mapped-types';
import { CreateSalesmanDto } from './create-salesman.dto';
import { IsOptional, IsBoolean } from 'class-validator';

/**
 * DTO for updating an existing salesman.
 * All fields from CreateSalesmanDto are optional, plus isActive flag.
 */
export class UpdateSalesmanDto extends PartialType(CreateSalesmanDto) {
  /**
   * Active status flag.
   * @example true
   */
  @IsOptional()
  @IsBoolean({ message: 'isActive harus berupa boolean' })
  isActive?: boolean;
}
