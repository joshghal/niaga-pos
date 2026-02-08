import { PartialType } from '@nestjs/mapped-types';
import { CreateSupplierDto } from './create-supplier.dto';

/**
 * DTO for updating an existing supplier.
 * All fields from CreateSupplierDto are optional.
 */
export class UpdateSupplierDto extends PartialType(CreateSupplierDto) {}
