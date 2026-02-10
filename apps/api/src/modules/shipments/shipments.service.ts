import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateShipmentDto } from './dto/create-shipment.dto';
import { QueryShipmentDto } from './dto/query-shipment.dto';

@Injectable()
export class ShipmentsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: QueryShipmentDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.ShipmentWhereInput = {};

    if (query.search) {
      where.OR = [
        { shipmentNo: { contains: query.search, mode: 'insensitive' } },
        { invoiceNumber: { contains: query.search, mode: 'insensitive' } },
      ];
    }
    if (query.dateFrom || query.dateTo) {
      where.shipmentDate = {};
      if (query.dateFrom) where.shipmentDate.gte = new Date(query.dateFrom);
      if (query.dateTo) where.shipmentDate.lte = new Date(query.dateTo);
    }

    const sortBy = query.sortBy ?? 'createdAt';
    const sortOrder = query.sortOrder ?? 'desc';
    const orderBy: Prisma.ShipmentOrderByWithRelationInput = {
      [sortBy]: sortOrder,
    };

    const [data, total] = await Promise.all([
      this.prisma.shipment.findMany({ where, orderBy, skip, take: limit }),
      this.prisma.shipment.count({ where }),
    ]);

    return {
      data,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async create(dto: CreateShipmentDto) {
    return this.prisma.shipment.create({
      data: {
        shipmentDate: new Date(dto.shipmentDate),
        shipmentNo: dto.shipmentNo,
        invoiceNumber: dto.invoiceNumber,
      },
    });
  }

  async remove(id: string) {
    const shipment = await this.prisma.shipment.findUnique({ where: { id } });
    if (!shipment) {
      throw new NotFoundException(`Muatan dengan ID ${id} tidak ditemukan`);
    }
    await this.prisma.shipment.delete({ where: { id } });
    return { message: `Muatan ${shipment.shipmentNo} berhasil dihapus` };
  }
}
