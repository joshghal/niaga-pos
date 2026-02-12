import {
  Controller,
  Get,
  Post,
  Param,
  Body,
  Query,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { PurchaseOrdersService } from './purchase-orders.service';
import { CreatePurchaseOrderDto } from './dto/create-purchase-order.dto';
import { QueryPurchaseOrderDto } from './dto/query-purchase-order.dto';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ParseUuidPipe } from '../../common/pipes/parse-uuid.pipe';

@Controller('orders')
export class PurchaseOrdersController {
  constructor(private readonly purchaseOrdersService: PurchaseOrdersService) {}

  @Get()
  @Roles(UserRole.admin, UserRole.super_admin, UserRole.warehouse)
  async findAll(@Query() query: QueryPurchaseOrderDto) {
    return this.purchaseOrdersService.findAll(query);
  }

  @Get(':id')
  @Roles(UserRole.admin, UserRole.super_admin, UserRole.warehouse)
  async findOne(@Param('id', ParseUuidPipe) id: string) {
    const order = await this.purchaseOrdersService.findOne(id);
    return { data: order };
  }

  @Post()
  @Roles(UserRole.admin, UserRole.super_admin)
  @HttpCode(HttpStatus.CREATED)
  async create(
    @Body() dto: CreatePurchaseOrderDto,
    @CurrentUser('fullName') operator: string,
  ) {
    const order = await this.purchaseOrdersService.create(dto, operator);
    return {
      message: 'Pesanan berhasil dibuat',
      data: order,
    };
  }

  @Post(':id/receive')
  @Roles(UserRole.admin, UserRole.super_admin, UserRole.warehouse)
  @HttpCode(HttpStatus.OK)
  async receive(
    @Param('id', ParseUuidPipe) id: string,
    @CurrentUser('fullName') operator: string,
  ) {
    const result = await this.purchaseOrdersService.receive(id, operator);
    return {
      message: 'Pesanan berhasil diterima dan dikonversi ke pembelian',
      data: result,
    };
  }
}
