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
import { IsNotEmpty, IsString } from 'class-validator';
import { SalesService } from './sales.service';
import { CreateSaleDto } from './dto/create-sale.dto';
import { QuerySaleDto } from './dto/query-sale.dto';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ParseUuidPipe } from '../../common/pipes/parse-uuid.pipe';

class CancelSaleDto {
  @IsString({ message: 'Alasan pembatalan harus berupa teks' })
  @IsNotEmpty({ message: 'Alasan pembatalan tidak boleh kosong' })
  reason!: string;
}

@Controller('sales')
export class SalesController {
  constructor(private readonly salesService: SalesService) {}

  // ------------------------------------------------------------------
  // GET /api/sales — paginated list (all authenticated users)
  // ------------------------------------------------------------------
  @Get()
  async findAll(@Query() query: QuerySaleDto) {
    return this.salesService.findAll(query);
  }

  // ------------------------------------------------------------------
  // GET /api/sales/:id — single sale detail with FIFO traceability
  // ------------------------------------------------------------------
  @Get(':id')
  async findOne(@Param('id', ParseUuidPipe) id: string) {
    const sale = await this.salesService.findOne(id);

    return {
      data: sale,
    };
  }

  // ------------------------------------------------------------------
  // POST /api/sales — create sale with FIFO (cashier, admin, super_admin)
  // ------------------------------------------------------------------
  @Roles(UserRole.cashier, UserRole.admin, UserRole.super_admin)
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(
    @Body() dto: CreateSaleDto,
    @CurrentUser('fullName') operator: string,
  ) {
    const sale = await this.salesService.create(dto, operator);

    return {
      message: 'Penjualan berhasil ditambahkan',
      data: sale,
    };
  }

  // ------------------------------------------------------------------
  // PUT /api/sales/:id — correct sale (reverse + re-create)
  // ------------------------------------------------------------------
  @Roles(UserRole.admin, UserRole.super_admin)
  @Put(':id')
  async correct(
    @Param('id', ParseUuidPipe) id: string,
    @Body() dto: CreateSaleDto,
    @CurrentUser('fullName') operator: string,
  ) {
    const sale = await this.salesService.correctSale(id, dto, operator);
    return {
      message: 'Penjualan berhasil dikoreksi',
      data: sale,
    };
  }

  // ------------------------------------------------------------------
  // DELETE /api/sales/:id/cancel — cancel with FIFO reversal (admin only)
  // ------------------------------------------------------------------
  @Roles(UserRole.admin, UserRole.super_admin)
  @Delete(':id/cancel')
  async cancel(
    @Param('id', ParseUuidPipe) id: string,
    @Body() dto: CancelSaleDto,
    @CurrentUser('fullName') operator: string,
  ) {
    return this.salesService.cancel(id, operator, dto.reason);
  }
}
