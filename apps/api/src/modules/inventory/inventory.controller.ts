import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { InventoryService } from './inventory.service';
import { CreateStockAdjustmentDto } from './dto/create-stock-adjustment.dto';
import { CreateTransferDto } from './dto/create-transfer.dto';
import { CreateTransferTypeDto } from './dto/create-transfer-type.dto';
import { CreateStockOpnameDto } from './dto/create-stock-opname.dto';
import {
  QueryStockAdjustmentDto,
  QueryTransferDto,
  QueryStockMutationDto,
} from './dto/query-inventory.dto';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ParseUuidPipe } from '../../common/pipes/parse-uuid.pipe';

@Controller('inventory')
export class InventoryController {
  constructor(private readonly inventoryService: InventoryService) {}

  // ------------------------------------------------------------------
  // GET /api/inventory/adjustments — paginated stock adjustments
  // ------------------------------------------------------------------
  @Roles(UserRole.admin, UserRole.super_admin, UserRole.warehouse)
  @Get('adjustments')
  async findStockAdjustments(
    @Query() query: QueryStockAdjustmentDto,
    @CurrentUser('role') userRole: string,
  ) {
    return this.inventoryService.findStockAdjustments(query, userRole);
  }

  // ------------------------------------------------------------------
  // POST /api/inventory/adjustments — create stock adjustment
  // ------------------------------------------------------------------
  @Roles(UserRole.admin, UserRole.super_admin)
  @Post('adjustments')
  @HttpCode(HttpStatus.CREATED)
  async createStockAdjustment(
    @Body() dto: CreateStockAdjustmentDto,
    @CurrentUser('fullName') operator: string,
  ) {
    const adjustment = await this.inventoryService.createStockAdjustment(
      dto,
      operator,
    );

    return {
      message: 'Penyesuaian stok berhasil dibuat',
      data: adjustment,
    };
  }

  // ------------------------------------------------------------------
  // GET /api/inventory/transfers — paginated transfers
  // ------------------------------------------------------------------
  @Roles(UserRole.admin, UserRole.super_admin, UserRole.warehouse)
  @Get('transfers')
  async findTransfers(@Query() query: QueryTransferDto) {
    return this.inventoryService.findTransfers(query);
  }

  // ------------------------------------------------------------------
  // POST /api/inventory/transfers — create stock transfer
  // ------------------------------------------------------------------
  @Roles(UserRole.admin, UserRole.super_admin, UserRole.warehouse)
  @Post('transfers')
  @HttpCode(HttpStatus.CREATED)
  async createTransfer(
    @Body() dto: CreateTransferDto,
    @CurrentUser('fullName') operator: string,
  ) {
    const transfer = await this.inventoryService.createTransfer(dto, operator);

    return {
      message: 'Transfer barang berhasil dibuat',
      data: transfer,
    };
  }

  // ------------------------------------------------------------------
  // GET /api/inventory/mutations — stock mutation log per product
  // ------------------------------------------------------------------
  @Get('mutations')
  async getStockMutation(@Query() query: QueryStockMutationDto) {
    return this.inventoryService.getStockMutation(query);
  }

  // ------------------------------------------------------------------
  // GET /api/inventory/transfer-types — list all transfer types
  // ------------------------------------------------------------------
  @Get('transfer-types')
  async findTransferTypes() {
    return this.inventoryService.findTransferTypes();
  }

  // ------------------------------------------------------------------
  // POST /api/inventory/transfer-types — create transfer type (admin)
  // ------------------------------------------------------------------
  @Roles(UserRole.admin, UserRole.super_admin)
  @Post('transfer-types')
  @HttpCode(HttpStatus.CREATED)
  async createTransferType(@Body() dto: CreateTransferTypeDto) {
    const data = await this.inventoryService.createTransferType(dto);
    return { message: 'Tipe transfer berhasil dibuat', data };
  }

  // ------------------------------------------------------------------
  // POST /api/inventory/stock-opname — batch stock opname
  // ------------------------------------------------------------------
  @Roles(UserRole.admin, UserRole.super_admin)
  @Post('stock-opname')
  @HttpCode(HttpStatus.CREATED)
  async stockOpname(
    @Body() dto: CreateStockOpnameDto,
    @CurrentUser('fullName') operator: string,
  ) {
    const result = await this.inventoryService.stockOpname(dto, operator);
    return {
      message: 'Stock opname berhasil diproses',
      data: result,
    };
  }

  // ------------------------------------------------------------------
  // PATCH /api/inventory/transfers/:id/confirm — confirm transfer receipt
  // ------------------------------------------------------------------
  @Roles(UserRole.admin, UserRole.super_admin, UserRole.warehouse)
  @Patch('transfers/:id/confirm')
  async confirmTransfer(@Param('id', ParseUuidPipe) id: string) {
    const result = await this.inventoryService.confirmTransfer(id);
    return {
      message: 'Transfer berhasil dikonfirmasi',
      data: result,
    };
  }
}
