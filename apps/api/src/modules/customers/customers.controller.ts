import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { CustomersService } from './customers.service';
import { CreateCustomerDto } from './dto/create-customer.dto';
import { UpdateCustomerDto } from './dto/update-customer.dto';
import { QueryCustomerDto } from './dto/query-customer.dto';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ParseUuidPipe } from '../../common/pipes/parse-uuid.pipe';

@Controller('customers')
export class CustomersController {
  constructor(private readonly customersService: CustomersService) {}

  // ------------------------------------------------------------------
  // GET /api/customers
  // ------------------------------------------------------------------
  @Get()
  async findAll(
    @Query() query: QueryCustomerDto,
    @CurrentUser('role') userRole: string,
  ) {
    return this.customersService.findAll(query, userRole);
  }

  // ------------------------------------------------------------------
  // GET /api/customers/:id
  // ------------------------------------------------------------------
  @Get(':id')
  async findOne(
    @Param('id', ParseUuidPipe) id: string,
    @CurrentUser('role') userRole: string,
  ) {
    return this.customersService.findOne(id, userRole);
  }

  // ------------------------------------------------------------------
  // POST /api/customers
  // ------------------------------------------------------------------
  @Roles(UserRole.admin, UserRole.super_admin)
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() dto: CreateCustomerDto) {
    const customer = await this.customersService.create(dto);

    return {
      message: 'Pelanggan berhasil ditambahkan',
      data: customer,
    };
  }

  // ------------------------------------------------------------------
  // PUT /api/customers/:id
  // ------------------------------------------------------------------
  @Roles(UserRole.admin, UserRole.super_admin)
  @Put(':id')
  async update(
    @Param('id', ParseUuidPipe) id: string,
    @Body() dto: UpdateCustomerDto,
  ) {
    const customer = await this.customersService.update(id, dto);

    return {
      message: 'Pelanggan berhasil diperbarui',
      data: customer,
    };
  }

  // ------------------------------------------------------------------
  // DELETE /api/customers/:id (soft delete)
  // ------------------------------------------------------------------
  @Roles(UserRole.admin, UserRole.super_admin)
  @Delete(':id')
  async remove(@Param('id', ParseUuidPipe) id: string) {
    const customer = await this.customersService.softDelete(id);

    return {
      message: 'Pelanggan berhasil dinonaktifkan',
      data: customer,
    };
  }

  // ------------------------------------------------------------------
  // GET /api/customers/:id/transactions
  // ------------------------------------------------------------------
  @Get(':id/transactions')
  async getTransactions(
    @Param('id', ParseUuidPipe) id: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.customersService.getTransactions(id, { page, limit });
  }
}
