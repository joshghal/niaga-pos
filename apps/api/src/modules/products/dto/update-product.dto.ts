import { PartialType } from '@nestjs/mapped-types';
import { CreateProductDto } from './create-product.dto';

/**
 * DTO for updating an existing product.
 * All fields from CreateProductDto become optional.
 */
export class UpdateProductDto extends PartialType(CreateProductDto) {}
