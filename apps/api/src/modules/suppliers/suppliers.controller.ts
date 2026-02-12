import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  ParseUUIDPipe,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { SuppliersService } from './suppliers.service';
import { CreateSupplierDto } from './dto/create-supplier.dto';
import { UpdateSupplierDto } from './dto/update-supplier.dto';
import { QuerySupplierDto } from './dto/query-supplier.dto';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser, JwtPayload } from '../../common/decorators/current-user.decorator';

@Controller('suppliers')
export class SuppliersController {
  constructor(private readonly suppliersService: SuppliersService) {}

  /**
   * GET /api/suppliers
   * Get paginated list of suppliers.
   * Accessible by all authenticated users.
   */
  @Get()
  async findAll(
    @Query() query: QuerySupplierDto,
    @CurrentUser('role') userRole: string,
  ) {
    return this.suppliersService.findAll(query, userRole);
  }

  /**
   * GET /api/suppliers/:id/purchases
   * Get paginated purchase history for a supplier.
   */
  @Get(':id/purchases')
  async findPurchaseHistory(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.suppliersService.findPurchaseHistory(id, {
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
    });
  }

  /**
   * GET /api/suppliers/:id
   * Get a single supplier by ID.
   * Accessible by all authenticated users.
   */
  @Get(':id')
  async findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('role') userRole: string,
  ) {
    return this.suppliersService.findOne(id, userRole);
  }

  /**
   * POST /api/suppliers
   * Create a new supplier.
   * Requires admin or super_admin role.
   */
  @Roles(UserRole.admin, UserRole.super_admin)
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() dto: CreateSupplierDto) {
    const supplier = await this.suppliersService.create(dto);

    return {
      message: 'Supplier berhasil ditambahkan',
      data: supplier,
    };
  }

  /**
   * PUT /api/suppliers/:id
   * Update an existing supplier.
   * Requires admin or super_admin role.
   */
  @Roles(UserRole.admin, UserRole.super_admin)
  @Put(':id')
  @HttpCode(HttpStatus.OK)
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSupplierDto,
  ) {
    const supplier = await this.suppliersService.update(id, dto);

    return {
      message: 'Supplier berhasil diperbarui',
      data: supplier,
    };
  }

  /**
   * DELETE /api/suppliers/:id
   * Soft delete a supplier (set isActive = false).
   * Requires admin or super_admin role.
   * Rejects if supplier has outstanding AP.
   */
  @Roles(UserRole.admin, UserRole.super_admin)
  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    await this.suppliersService.softDelete(id);

    return {
      message: 'Supplier berhasil dihapus',
    };
  }
}
