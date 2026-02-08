import { PartialType } from '@nestjs/mapped-types';
import { CreateCustomerDto } from './create-customer.dto';

/**
 * DTO for updating an existing customer.
 * All fields from CreateCustomerDto become optional.
 */
export class UpdateCustomerDto extends PartialType(CreateCustomerDto) {}
