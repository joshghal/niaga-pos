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
import { ShipmentsService } from './shipments.service';
import { CreateShipmentDto } from './dto/create-shipment.dto';
import { QueryShipmentDto } from './dto/query-shipment.dto';
import { Roles } from '../../common/decorators/roles.decorator';
import { ParseUuidPipe } from '../../common/pipes/parse-uuid.pipe';

@Controller('shipments')
export class ShipmentsController {
  constructor(private readonly shipmentsService: ShipmentsService) {}

  @Roles(UserRole.admin, UserRole.super_admin, UserRole.warehouse)
  @Get()
  async findAll(@Query() query: QueryShipmentDto) {
    return this.shipmentsService.findAll(query);
  }

  @Roles(UserRole.admin, UserRole.super_admin)
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() dto: CreateShipmentDto) {
    const data = await this.shipmentsService.create(dto);
    return { message: 'Muatan berhasil dibuat', data };
  }

  @Roles(UserRole.admin, UserRole.super_admin)
  @Delete(':id')
  async remove(@Param('id', ParseUuidPipe) id: string) {
    return this.shipmentsService.remove(id);
  }
}
