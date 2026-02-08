import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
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
}
