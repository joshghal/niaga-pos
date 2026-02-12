import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { ReturnsService } from './returns.service';
import { CreateSaleReturnDto } from './dto/create-sale-return.dto';
import { CreatePurchaseReturnDto } from './dto/create-purchase-return.dto';
import { QueryReturnDto } from './dto/query-return.dto';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ParseUuidPipe } from '../../common/pipes/parse-uuid.pipe';

@Controller('returns')
export class ReturnsController {
  constructor(private readonly returnsService: ReturnsService) {}

  // ------------------------------------------------------------------
  // GET /api/returns/sales — paginated sale returns
  // ------------------------------------------------------------------
  @Get('sales')
  async findSaleReturns(@Query() query: QueryReturnDto) {
    return this.returnsService.findSaleReturns(query);
  }

  // ------------------------------------------------------------------
  // GET /api/returns/purchases — paginated purchase returns
  // ------------------------------------------------------------------
  @Get('purchases')
  async findPurchaseReturns(@Query() query: QueryReturnDto) {
    return this.returnsService.findPurchaseReturns(query);
  }

  // ------------------------------------------------------------------
  // POST /api/returns/sales — create sale return (cashier, admin, super_admin)
  // ------------------------------------------------------------------
  @Roles(UserRole.cashier, UserRole.admin, UserRole.super_admin)
  @Post('sales')
  @HttpCode(HttpStatus.CREATED)
  async createSaleReturn(
    @Body() dto: CreateSaleReturnDto,
    @CurrentUser('fullName') operator: string,
  ) {
    const saleReturn = await this.returnsService.createSaleReturn(
      dto,
      operator,
    );

    return {
      message: 'Retur penjualan berhasil dibuat',
      data: saleReturn,
    };
  }

  // ------------------------------------------------------------------
  // POST /api/returns/purchases — create purchase return (admin, super_admin)
  // ------------------------------------------------------------------
  @Roles(UserRole.admin, UserRole.super_admin)
  @Post('purchases')
  @HttpCode(HttpStatus.CREATED)
  async createPurchaseReturn(
    @Body() dto: CreatePurchaseReturnDto,
    @CurrentUser('fullName') operator: string,
  ) {
    const purchaseReturn = await this.returnsService.createPurchaseReturn(
      dto,
      operator,
    );

    return {
      message: 'Retur pembelian berhasil dibuat',
      data: purchaseReturn,
    };
  }

  // ------------------------------------------------------------------
  // DELETE /api/returns/sales/:id — delete sale return (super_admin only)
  // ------------------------------------------------------------------
  @Roles(UserRole.super_admin)
  @Delete('sales/:id')
  async deleteSaleReturn(@Param('id', ParseUuidPipe) id: string) {
    await this.returnsService.deleteSaleReturn(id);
    return { message: 'Retur penjualan berhasil dihapus' };
  }

  // ------------------------------------------------------------------
  // DELETE /api/returns/purchases/:id — delete purchase return (super_admin only)
  // ------------------------------------------------------------------
  @Roles(UserRole.super_admin)
  @Delete('purchases/:id')
  async deletePurchaseReturn(@Param('id', ParseUuidPipe) id: string) {
    await this.returnsService.deletePurchaseReturn(id);
    return { message: 'Retur pembelian berhasil dihapus' };
  }
}
