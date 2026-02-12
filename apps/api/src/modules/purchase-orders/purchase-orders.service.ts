import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { PurchasesService } from '../purchases/purchases.service';
import { CreatePurchaseOrderDto } from './dto/create-purchase-order.dto';
import { QueryPurchaseOrderDto } from './dto/query-purchase-order.dto';

@Injectable()
export class PurchaseOrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly purchasesService: PurchasesService,
  ) {}

  async findAll(query: QueryPurchaseOrderDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: any = {};

    if (query.status) {
      where.status = query.status;
    }

    if (query.supplierId) {
      where.supplierId = query.supplierId;
    }

    const [data, total] = await Promise.all([
      this.prisma.purchaseOrder.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          supplier: { select: { id: true, code: true, name: true } },
          details: {
            include: {
              product: { select: { id: true, code: true, name: true, unit: true } },
            },
          },
        },
      }),
      this.prisma.purchaseOrder.count({ where }),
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
    const order = await this.prisma.purchaseOrder.findUnique({
      where: { id },
      include: {
        supplier: { select: { id: true, code: true, name: true } },
        details: {
          include: {
            product: { select: { id: true, code: true, name: true, unit: true } },
          },
        },
      },
    });

    if (!order) {
      throw new NotFoundException(`Pesanan dengan ID ${id} tidak ditemukan`);
    }

    return order;
  }

  async create(dto: CreatePurchaseOrderDto, operator: string) {
    // Validate supplier
    const supplier = await this.prisma.supplier.findUnique({
      where: { id: dto.supplierId },
    });
    if (!supplier) {
      throw new NotFoundException(
        `Supplier dengan ID ${dto.supplierId} tidak ditemukan`,
      );
    }

    // Validate all products
    const productIds = dto.items.map((i) => i.productId);
    const products = await this.prisma.product.findMany({
      where: { id: { in: productIds } },
      select: { id: true },
    });
    if (products.length !== productIds.length) {
      throw new BadRequestException('Satu atau lebih produk tidak ditemukan');
    }

    // Auto-generate order number
    const lastOrder = await this.prisma.purchaseOrder.findFirst({
      orderBy: { createdAt: 'desc' },
      select: { orderNumber: true },
    });

    let nextNum = 1;
    if (lastOrder?.orderNumber) {
      const match = lastOrder.orderNumber.match(/PO-(\d+)/);
      if (match) nextNum = parseInt(match[1]) + 1;
    }
    const orderNumber = `PO-${String(nextNum).padStart(6, '0')}`;

    return this.prisma.purchaseOrder.create({
      data: {
        orderNumber,
        orderDate: new Date(dto.orderDate),
        supplierId: dto.supplierId,
        notes: dto.notes,
        operator,
        details: {
          create: dto.items.map((item) => ({
            productId: item.productId,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
          })),
        },
      },
      include: {
        supplier: { select: { id: true, code: true, name: true } },
        details: {
          include: {
            product: { select: { id: true, code: true, name: true, unit: true } },
          },
        },
      },
    });
  }

  async receive(id: string, operator: string) {
    const order = await this.prisma.purchaseOrder.findUnique({
      where: { id },
      include: {
        details: true,
        supplier: true,
      },
    });

    if (!order) {
      throw new NotFoundException(`Pesanan dengan ID ${id} tidak ditemukan`);
    }

    if (order.status === 'received') {
      throw new ConflictException('Pesanan sudah diterima sebelumnya');
    }

    if (order.status === 'cancelled') {
      throw new BadRequestException('Pesanan sudah dibatalkan');
    }

    // Create purchase from PO via the existing purchases service
    const purchaseDto = {
      supplierId: order.supplierId,
      invoiceNumber: `PUR-${order.orderNumber}`,
      purchaseDate: new Date().toISOString().slice(0, 10),
      purchaseType: 'tunai' as const,
      details: order.details.map((d) => ({
        productId: d.productId,
        quantity: Number(d.quantity),
        purchasePrice: Number(d.unitPrice),
        discount1: 0,
        discount2: 0,
        discount3: 0,
        discount4: 0,
        taxPct: 0,
      })),
    };

    const purchase = await this.purchasesService.create(purchaseDto, operator);

    // Mark PO as received and update receivedQty
    await this.prisma.$transaction(async (tx) => {
      await tx.purchaseOrder.update({
        where: { id },
        data: { status: 'received' },
      });

      // Update receivedQty for each detail
      for (const detail of order.details) {
        await tx.purchaseOrderDetail.update({
          where: { id: detail.id },
          data: { receivedQty: detail.quantity },
        });
      }
    });

    return {
      purchaseOrder: await this.findOne(id),
      purchase,
    };
  }
}
