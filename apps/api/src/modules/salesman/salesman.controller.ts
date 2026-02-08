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
import { SalesmanService } from './salesman.service';
import { CreateSalesmanDto } from './dto/create-salesman.dto';
import { UpdateSalesmanDto } from './dto/update-salesman.dto';
import { QuerySalesmanDto } from './dto/query-salesman.dto';
import { Roles } from '../../common/decorators/roles.decorator';

/**
 * Controller for managing salesmen/sales personnel.
 * Handles CRUD operations and commission tracking.
 */
@Controller('salesman')
export class SalesmanController {
  constructor(private readonly salesmanService: SalesmanService) {}

  // ------------------------------------------------------------------
  // GET /api/salesman
  // Get paginated list of salesmen
  // ------------------------------------------------------------------
  @Get()
  @HttpCode(HttpStatus.OK)
  async findAll(@Query() query: QuerySalesmanDto) {
    return this.salesmanService.findAll(query);
  }

  // ------------------------------------------------------------------
  // GET /api/salesman/:id
  // Get a single salesman by ID
  // ------------------------------------------------------------------
  @Get(':id')
  @HttpCode(HttpStatus.OK)
  async findOne(
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.salesmanService.findOne(id);
  }

  // ------------------------------------------------------------------
  // POST /api/salesman
  // Create a new salesman (admin/super_admin only)
  // ------------------------------------------------------------------
  @Post()
  @Roles(UserRole.admin, UserRole.super_admin)
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() dto: CreateSalesmanDto) {
    const salesman = await this.salesmanService.create(dto);
    return {
      message: 'Salesman berhasil ditambahkan',
      data: salesman,
    };
  }

  // ------------------------------------------------------------------
  // PUT /api/salesman/:id
  // Update an existing salesman (admin/super_admin only)
  // ------------------------------------------------------------------
  @Put(':id')
  @Roles(UserRole.admin, UserRole.super_admin)
  @HttpCode(HttpStatus.OK)
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSalesmanDto,
  ) {
    const salesman = await this.salesmanService.update(id, dto);
    return {
      message: 'Salesman berhasil diperbarui',
      data: salesman,
    };
  }

  // ------------------------------------------------------------------
  // DELETE /api/salesman/:id
  // Soft delete a salesman (admin/super_admin only)
  // ------------------------------------------------------------------
  @Delete(':id')
  @Roles(UserRole.admin, UserRole.super_admin)
  @HttpCode(HttpStatus.OK)
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    const salesman = await this.salesmanService.softDelete(id);
    return {
      message: 'Salesman berhasil dihapus (soft delete)',
      data: salesman,
    };
  }

  // ------------------------------------------------------------------
  // GET /api/salesman/:id/commission-summary
  // Get commission summary for a salesman
  // ------------------------------------------------------------------
  @Get(':id/commission-summary')
  @HttpCode(HttpStatus.OK)
  async getCommissionSummary(
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.salesmanService.getCommissionSummary(id);
  }
}
