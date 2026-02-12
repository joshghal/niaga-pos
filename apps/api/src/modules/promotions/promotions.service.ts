import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreatePromotionDto } from './dto/create-promotion.dto';
import { UpdatePromotionDto } from './dto/update-promotion.dto';
import { BulkUpdatePromotionDto } from './dto/bulk-update-promotion.dto';
import { QueryPromotionDto } from './dto/query-promotion.dto';

@Injectable()
export class PromotionsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: QueryPromotionDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: any = {};

    if (query.promoType) {
      where.promoType = query.promoType;
    }

    if (query.activeOnly === 'true') {
      where.isActive = true;
      where.endDate = { gte: new Date() };
    }

    if (query.search) {
      where.OR = [
        { description: { contains: query.search, mode: 'insensitive' } },
        { product: { name: { contains: query.search, mode: 'insensitive' } } },
      ];
    }

    const [data, total] = await Promise.all([
      this.prisma.promotion.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          product: { select: { id: true, code: true, name: true } },
          category: { select: { id: true, code: true, name: true } },
        },
      }),
      this.prisma.promotion.count({ where }),
    ]);

    return {
      data,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findOne(id: string) {
    const promo = await this.prisma.promotion.findUnique({
      where: { id },
      include: {
        product: { select: { id: true, code: true, name: true } },
        category: { select: { id: true, code: true, name: true } },
      },
    });

    if (!promo) {
      throw new NotFoundException(`Promosi dengan ID ${id} tidak ditemukan`);
    }

    return promo;
  }

  async create(dto: CreatePromotionDto) {
    // Validate at least productId or categoryId is provided
    if (!dto.productId && !dto.categoryId) {
      throw new BadRequestException(
        'Harus mengisi productId atau categoryId',
      );
    }

    // Validate product exists if productId is provided
    if (dto.productId) {
      const product = await this.prisma.product.findUnique({
        where: { id: dto.productId },
      });
      if (!product) {
        throw new NotFoundException(
          `Produk dengan ID ${dto.productId} tidak ditemukan`,
        );
      }
    }

    // Validate category exists if categoryId is provided
    if (dto.categoryId) {
      const category = await this.prisma.category.findUnique({
        where: { id: dto.categoryId },
      });
      if (!category) {
        throw new NotFoundException(
          `Kategori dengan ID ${dto.categoryId} tidak ditemukan`,
        );
      }
    }

    // Validate date range
    if (new Date(dto.endDate) < new Date(dto.startDate)) {
      throw new BadRequestException(
        'Tanggal akhir tidak boleh sebelum tanggal mulai',
      );
    }

    return this.prisma.promotion.create({
      data: {
        promoType: dto.promoType,
        productId: dto.productId ?? null,
        categoryId: dto.categoryId ?? null,
        discountPct: dto.discountPct ?? 0,
        fixedPrice: dto.fixedPrice ?? 0,
        buyQty: dto.buyQty ?? 0,
        getQty: dto.getQty ?? 0,
        pointValue: dto.pointValue ?? 0,
        startDate: new Date(dto.startDate),
        endDate: new Date(dto.endDate),
        isActive: dto.isActive ?? true,
        description: dto.description,
      },
      include: {
        product: { select: { id: true, code: true, name: true } },
        category: { select: { id: true, code: true, name: true } },
      },
    });
  }

  async update(id: string, dto: UpdatePromotionDto) {
    const existing = await this.prisma.promotion.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new NotFoundException(`Promosi dengan ID ${id} tidak ditemukan`);
    }

    // Validate product if changed
    if (dto.productId) {
      const product = await this.prisma.product.findUnique({
        where: { id: dto.productId },
      });
      if (!product) {
        throw new NotFoundException(
          `Produk dengan ID ${dto.productId} tidak ditemukan`,
        );
      }
    }

    // Validate category if changed
    if (dto.categoryId) {
      const category = await this.prisma.category.findUnique({
        where: { id: dto.categoryId },
      });
      if (!category) {
        throw new NotFoundException(
          `Kategori dengan ID ${dto.categoryId} tidak ditemukan`,
        );
      }
    }

    const data: any = {};
    if (dto.promoType !== undefined) data.promoType = dto.promoType;
    if (dto.productId !== undefined) data.productId = dto.productId;
    if (dto.categoryId !== undefined) data.categoryId = dto.categoryId;
    if (dto.discountPct !== undefined) data.discountPct = dto.discountPct;
    if (dto.fixedPrice !== undefined) data.fixedPrice = dto.fixedPrice;
    if (dto.buyQty !== undefined) data.buyQty = dto.buyQty;
    if (dto.getQty !== undefined) data.getQty = dto.getQty;
    if (dto.pointValue !== undefined) data.pointValue = dto.pointValue;
    if (dto.startDate !== undefined) data.startDate = new Date(dto.startDate);
    if (dto.endDate !== undefined) data.endDate = new Date(dto.endDate);
    if (dto.isActive !== undefined) data.isActive = dto.isActive;
    if (dto.description !== undefined) data.description = dto.description;

    return this.prisma.promotion.update({
      where: { id },
      data,
      include: {
        product: { select: { id: true, code: true, name: true } },
        category: { select: { id: true, code: true, name: true } },
      },
    });
  }

  async remove(id: string) {
    const existing = await this.prisma.promotion.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new NotFoundException(`Promosi dengan ID ${id} tidak ditemukan`);
    }

    return this.prisma.promotion.delete({ where: { id } });
  }

  async bulkUpdate(dto: BulkUpdatePromotionDto) {
    // Validate all IDs exist
    const existing = await this.prisma.promotion.findMany({
      where: { id: { in: dto.ids } },
      select: { id: true },
    });

    if (existing.length !== dto.ids.length) {
      const foundIds = new Set(existing.map((p) => p.id));
      const missing = dto.ids.filter((id) => !foundIds.has(id));
      throw new NotFoundException(
        `Promosi tidak ditemukan: ${missing.join(', ')}`,
      );
    }

    // Build update data
    const data: any = {};
    if (dto.updates.discountPct !== undefined)
      data.discountPct = dto.updates.discountPct;
    if (dto.updates.fixedPrice !== undefined)
      data.fixedPrice = dto.updates.fixedPrice;
    if (dto.updates.buyQty !== undefined) data.buyQty = dto.updates.buyQty;
    if (dto.updates.getQty !== undefined) data.getQty = dto.updates.getQty;
    if (dto.updates.isActive !== undefined) data.isActive = dto.updates.isActive;
    if (dto.updates.startDate !== undefined)
      data.startDate = new Date(dto.updates.startDate);
    if (dto.updates.endDate !== undefined)
      data.endDate = new Date(dto.updates.endDate);
    if (dto.updates.description !== undefined)
      data.description = dto.updates.description;
    if (dto.updates.promoType !== undefined)
      data.promoType = dto.updates.promoType;
    if (dto.updates.pointValue !== undefined)
      data.pointValue = dto.updates.pointValue;

    const result = await this.prisma.promotion.updateMany({
      where: { id: { in: dto.ids } },
      data,
    });

    return { count: result.count };
  }
}
