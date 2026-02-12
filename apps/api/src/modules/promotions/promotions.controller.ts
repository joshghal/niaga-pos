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
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { PromotionsService } from './promotions.service';
import { CreatePromotionDto } from './dto/create-promotion.dto';
import { UpdatePromotionDto } from './dto/update-promotion.dto';
import { BulkUpdatePromotionDto } from './dto/bulk-update-promotion.dto';
import { QueryPromotionDto } from './dto/query-promotion.dto';
import { Roles } from '../../common/decorators/roles.decorator';
import { ParseUuidPipe } from '../../common/pipes/parse-uuid.pipe';

@Controller('promotions')
export class PromotionsController {
  constructor(private readonly promotionsService: PromotionsService) {}

  @Get()
  async findAll(@Query() query: QueryPromotionDto) {
    return this.promotionsService.findAll(query);
  }

  @Get(':id')
  async findOne(@Param('id', ParseUuidPipe) id: string) {
    const promo = await this.promotionsService.findOne(id);
    return { data: promo };
  }

  @Post()
  @Roles(UserRole.admin, UserRole.super_admin)
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() dto: CreatePromotionDto) {
    const promo = await this.promotionsService.create(dto);
    return {
      message: 'Promosi berhasil dibuat',
      data: promo,
    };
  }

  @Put('bulk')
  @Roles(UserRole.admin, UserRole.super_admin)
  async bulkUpdate(@Body() dto: BulkUpdatePromotionDto) {
    const result = await this.promotionsService.bulkUpdate(dto);
    return {
      message: `${result.count} promosi berhasil diperbarui`,
      data: result,
    };
  }

  @Put(':id')
  @Roles(UserRole.admin, UserRole.super_admin)
  async update(
    @Param('id', ParseUuidPipe) id: string,
    @Body() dto: UpdatePromotionDto,
  ) {
    const promo = await this.promotionsService.update(id, dto);
    return {
      message: 'Promosi berhasil diperbarui',
      data: promo,
    };
  }

  @Delete(':id')
  @Roles(UserRole.admin, UserRole.super_admin)
  @HttpCode(HttpStatus.OK)
  async remove(@Param('id', ParseUuidPipe) id: string) {
    await this.promotionsService.remove(id);
    return { message: 'Promosi berhasil dihapus' };
  }
}
