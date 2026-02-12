import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { PurchasesService } from './purchases.service';
import { CreatePurchaseDto } from './dto/create-purchase.dto';
import { QueryPurchaseDto } from './dto/query-purchase.dto';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ParseUuidPipe } from '../../common/pipes/parse-uuid.pipe';

@Controller('purchases')
export class PurchasesController {
  constructor(private readonly purchasesService: PurchasesService) {}

  // ------------------------------------------------------------------
  // GET /api/purchases — paginated list (admin, super_admin, warehouse)
  // ------------------------------------------------------------------
  @Roles(UserRole.admin, UserRole.super_admin, UserRole.warehouse)
  @Get()
  async findAll(@Query() query: QueryPurchaseDto) {
    return this.purchasesService.findAll(query);
  }

  // ------------------------------------------------------------------
  // GET /api/purchases/:id — single purchase detail
  // ------------------------------------------------------------------
  @Roles(UserRole.admin, UserRole.super_admin, UserRole.warehouse)
  @Get(':id')
  async findOne(@Param('id', ParseUuidPipe) id: string) {
    const purchase = await this.purchasesService.findOne(id);

    return {
      data: purchase,
    };
  }

  // ------------------------------------------------------------------
  // POST /api/purchases — create (admin, super_admin only)
  // ------------------------------------------------------------------
  @Roles(UserRole.admin, UserRole.super_admin)
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(
    @Body() dto: CreatePurchaseDto,
    @CurrentUser('fullName') operator: string,
  ) {
    const purchase = await this.purchasesService.create(dto, operator);

    return {
      message: 'Pembelian berhasil ditambahkan',
      data: purchase,
    };
  }

  // ------------------------------------------------------------------
  // PUT /api/purchases/:id — koreksi / correction (admin, super_admin)
  // VB6 HpsFaktur: deletes old purchase completely, re-inserts corrected
  // ------------------------------------------------------------------
  @Roles(UserRole.admin, UserRole.super_admin)
  @Put(':id')
  async update(
    @Param('id', ParseUuidPipe) id: string,
    @Body() dto: CreatePurchaseDto,
    @CurrentUser('fullName') operator: string,
  ) {
    const purchase = await this.purchasesService.updatePurchase(id, dto, operator);

    return {
      message: 'Pembelian berhasil dikoreksi',
      data: purchase,
    };
  }

  // ------------------------------------------------------------------
  // DELETE /api/purchases/:id — delete purchase with FIFO reversal
  // P2-GAP-06: super_admin only, rejects if items have been sold
  // ------------------------------------------------------------------
  @Roles(UserRole.super_admin)
  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  async remove(@Param('id', ParseUuidPipe) id: string) {
    await this.purchasesService.deletePurchase(id);
    return { message: 'Pembelian berhasil dihapus' };
  }

  // ------------------------------------------------------------------
  // PATCH /api/purchases/:id/details/:detailId/validate — validate detail
  // DEV-PUR-09: supervisor confirmation before inventory is permanent
  // ------------------------------------------------------------------
  @Roles(UserRole.admin, UserRole.super_admin)
  @Patch(':id/details/:detailId/validate')
  async validateDetail(
    @Param('id', ParseUuidPipe) id: string,
    @Param('detailId', ParseUuidPipe) detailId: string,
  ) {
    const detail = await this.purchasesService.validateDetail(id, detailId);

    return {
      message: 'Detail pembelian berhasil divalidasi',
      data: detail,
    };
  }
}
