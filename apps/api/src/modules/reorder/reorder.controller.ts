import { Body, Controller, Get, Post, Put, Query } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { ReorderService } from './reorder.service';
import {
  ReorderSuggestionDto,
  ReorderCalculateDto,
  ReorderMovementDto,
  ReorderHistoryDto,
} from './dto/reorder-filter.dto';
import { SaveReorderDto } from './dto/save-reorder.dto';
import { Roles } from '../../common/decorators/roles.decorator';

@Controller('reorder')
export class ReorderController {
  constructor(private readonly reorderService: ReorderService) {}

  @Get('suggestions')
  async getSuggestions(@Query() dto: ReorderSuggestionDto) {
    const data = await this.reorderService.getSuggestions(dto);
    return { message: 'Saran pesanan berhasil dimuat', data };
  }

  @Post('calculate')
  async calculate(@Body() dto: ReorderCalculateDto) {
    const data = await this.reorderService.calculate(dto);
    return { message: 'Perhitungan pesanan berhasil', data };
  }

  @Roles(UserRole.admin, UserRole.super_admin)
  @Put()
  async saveReorder(@Body() dto: SaveReorderDto) {
    return this.reorderService.saveReorder(dto);
  }

  @Get('movement')
  async getMovement(@Query() dto: ReorderMovementDto) {
    const data = await this.reorderService.getMovement(dto);
    return { message: 'Data pergerakan stok berhasil dimuat', data };
  }

  @Get('history')
  async getHistory(@Query() dto: ReorderHistoryDto) {
    const data = await this.reorderService.getHistory(dto);
    return { message: 'Riwayat pesanan berhasil dimuat', data };
  }
}
