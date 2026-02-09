import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import Decimal from 'decimal.js';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateRedemptionDto } from './dto/create-redemption.dto';
import { QueryRedemptionDto } from './dto/query-loyalty.dto';
import { SettingsService } from '../settings/settings.service';

@Injectable()
export class LoyaltyService {
  private readonly logger = new Logger(LoyaltyService.name);

  constructor(private readonly prisma: PrismaService) {}

  // ====================================================================
  // getPointBalance — get or create point balance for customer
  // ====================================================================

  async getPointBalance(customerId: string) {
    const customer = await this.prisma.customer.findUnique({
      where: { id: customerId },
      select: { id: true, code: true, name: true },
    });

    if (!customer) {
      throw new NotFoundException(
        `Pelanggan dengan ID ${customerId} tidak ditemukan`,
      );
    }

    let pointBalance = await this.prisma.pointBalance.findUnique({
      where: { customerId },
    });

    if (!pointBalance) {
      pointBalance = await this.prisma.pointBalance.create({
        data: { customerId, balance: 0 },
      });
    }

    return {
      customer,
      balance: Number(pointBalance.balance),
    };
  }

  // ====================================================================
  // addPoints — add points to a customer's balance
  // ====================================================================

  async addPoints(customerId: string, points: number, operator: string) {
    const customer = await this.prisma.customer.findUnique({
      where: { id: customerId },
      select: { id: true, code: true, name: true },
    });

    if (!customer) {
      throw new NotFoundException(
        `Pelanggan dengan ID ${customerId} tidak ditemukan`,
      );
    }

    const pointBalance = await this.prisma.pointBalance.upsert({
      where: { customerId },
      update: { balance: { increment: points } },
      create: { customerId, balance: points },
    });

    this.logger.log(
      `Tambah ${points} poin untuk ${customer.name} oleh ${operator}. Saldo: ${pointBalance.balance}`,
    );

    return {
      customer,
      pointsAdded: points,
      balance: Number(pointBalance.balance),
    };
  }

  // ====================================================================
  // createRedemption — redeem points (deduct from balance)
  // ====================================================================

  async createRedemption(dto: CreateRedemptionDto, operator: string) {
    const customer = await this.prisma.customer.findUnique({
      where: { id: dto.customerId },
      select: { id: true, code: true, name: true, excludePoints: true },
    });

    if (!customer) {
      throw new NotFoundException(
        `Pelanggan dengan ID ${dto.customerId} tidak ditemukan`,
      );
    }

    // DEV-FIN-27: UMUM/NonPoin guard — VB6: FrmPelanggan.frm:820-827
    if (customer.code === '0000') {
      throw new BadRequestException(
        'Pelanggan UMUM tidak bisa melakukan penukaran poin',
      );
    }
    if (customer.excludePoints) {
      throw new BadRequestException(
        `Pelanggan "${customer.name}" dikecualikan dari program poin`,
      );
    }

    // Get current balance
    const pointBalance = await this.prisma.pointBalance.findUnique({
      where: { customerId: dto.customerId },
    });

    const currentBalance = pointBalance
      ? new Decimal(pointBalance.balance)
      : new Decimal(0);

    const redeemAmount = new Decimal(dto.pointsRedeemed);

    if (redeemAmount.gt(currentBalance)) {
      throw new BadRequestException(
        `Poin tidak cukup. Saldo: ${currentBalance.toFixed(0)}, diminta: ${redeemAmount.toFixed(0)}`,
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const referenceNo = await this.generateRedemptionNumber(
        tx,
        new Date(dto.redemptionDate),
      );

      // DEV-FIN-24: Capture balanceBefore/After for the redemption record
      const balanceBefore = currentBalance.toNumber();
      const balanceAfterVal = currentBalance.minus(redeemAmount).toNumber();

      const redemption = await tx.pointRedemption.create({
        data: {
          referenceNo,
          customerId: dto.customerId,
          redemptionDate: new Date(dto.redemptionDate),
          pointsRedeemed: redeemAmount.toNumber(),
          balanceBefore,
          balanceAfter: balanceAfterVal,
          notes: dto.notes ?? null,
          operator,
        },
        include: {
          customer: { select: { id: true, code: true, name: true } },
        },
      });

      // Deduct from balance
      await tx.pointBalance.update({
        where: { customerId: dto.customerId },
        data: { balance: { decrement: redeemAmount.toNumber() } },
      });

      this.logger.log(
        `Penukaran poin ${referenceNo}: ${redeemAmount} poin dari ${customer.name}. Sisa: ${balanceAfterVal}`,
      );

      return {
        ...redemption,
        balanceAfter: balanceAfterVal,
      };
    });
  }

  // ====================================================================
  // cancelRedemption — reverse a redemption (restore points)
  // ====================================================================

  async cancelRedemption(redemptionId: string, operator: string) {
    const redemption = await this.prisma.pointRedemption.findUnique({
      where: { id: redemptionId },
      select: {
        id: true,
        referenceNo: true,
        customerId: true,
        pointsRedeemed: true,
        isCancelled: true,
      },
    });

    if (!redemption) {
      throw new NotFoundException(
        `Penukaran poin dengan ID ${redemptionId} tidak ditemukan`,
      );
    }

    if (redemption.isCancelled) {
      throw new BadRequestException('Penukaran ini sudah dibatalkan');
    }

    return this.prisma.$transaction(async (tx) => {
      // Mark as cancelled
      const updated = await tx.pointRedemption.update({
        where: { id: redemptionId },
        data: {
          isCancelled: true,
          cancelledBy: operator,
        },
        include: {
          customer: { select: { id: true, code: true, name: true } },
        },
      });

      // Restore points
      await tx.pointBalance.update({
        where: { customerId: redemption.customerId },
        data: {
          balance: { increment: Number(redemption.pointsRedeemed) },
        },
      });

      this.logger.log(
        `Penukaran poin ${redemption.referenceNo} dibatalkan oleh ${operator}. ${redemption.pointsRedeemed} poin dikembalikan.`,
      );

      return updated;
    });
  }

  // ====================================================================
  // findRedemptions — paginated list
  // ====================================================================

  async findRedemptions(query: QueryRedemptionDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.PointRedemptionWhereInput = {};

    if (query.customerId) {
      where.customerId = query.customerId;
    }
    if (query.dateFrom || query.dateTo) {
      where.redemptionDate = {};
      if (query.dateFrom) where.redemptionDate.gte = new Date(query.dateFrom);
      if (query.dateTo) where.redemptionDate.lte = new Date(query.dateTo);
    }

    const sortBy = query.sortBy ?? 'createdAt';
    const sortOrder = query.sortOrder ?? 'desc';

    const [data, total] = await Promise.all([
      this.prisma.pointRedemption.findMany({
        where,
        orderBy: { [sortBy]: sortOrder },
        skip,
        take: limit,
        include: {
          customer: { select: { id: true, code: true, name: true } },
        },
      }),
      this.prisma.pointRedemption.count({ where }),
    ]);

    return {
      data,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  // ====================================================================
  // calculatePointsForSale — auto-earn points during sale
  // ====================================================================

  async calculatePointsForSale(
    tx: any,
    customerId: string,
    saleDetails: Array<{ productId: string; total: number; quantity?: number; costPrice?: number }>,
    saleDate: Date,
    paymentType: string,
    settingsService: SettingsService,
  ): Promise<number> {
    // Check loyalty_enabled
    const loyaltyEnabled = await settingsService.getTypedValue<boolean>('loyalty_enabled', false);
    if (!loyaltyEnabled) return 0;

    // Check no_points_on_kredit
    if (paymentType === 'kredit') {
      const noPointsOnKredit = await settingsService.getTypedValue<boolean>('no_points_on_kredit', false);
      if (noPointsOnKredit) return 0;
    }

    // Check UMUM customer
    const customer = await tx.customer.findUnique({
      where: { id: customerId },
      select: { code: true, excludePoints: true },
    });
    if (!customer || customer.code === '0000' || customer.excludePoints) return 0;

    // DEV-FIN-29: Check loyalty mode — per_item (NominalPoin) or profit (PoinTrans)
    const loyaltyMode = await settingsService.getTypedValue<string>('loyalty_mode', 'per_item');

    let totalPoints = 0;

    if (loyaltyMode === 'profit') {
      // VB6: MdlPenjualan.bas PoinTrans() — profit-based mode
      // Points earned from profit = (sellPrice - costPrice) * qty, then Math.floor(totalProfit / pointValue)
      for (const detail of saleDetails) {
        const promo = await tx.promotion.findFirst({
          where: {
            productId: detail.productId,
            isActive: true,
            startDate: { lte: saleDate },
            endDate: { gte: saleDate },
          },
        });

        if (promo) {
          const pointValue = Number(promo.pointValue);
          if (pointValue > 0) {
            // Get costPrice: prefer passed-in value, otherwise look up from product
            let cost = detail.costPrice;
            if (cost === undefined || cost === null) {
              const product = await tx.product.findUnique({
                where: { id: detail.productId },
                select: { costPrice: true },
              });
              cost = Number(product?.costPrice ?? 0);
            }

            const qty = detail.quantity ?? 1;
            const profit = detail.total - (cost * qty);
            totalPoints += Math.floor(Math.max(profit, 0) / pointValue);
          }
        }
      }
    } else {
      // Default: per_item mode — VB6: MdlPenjualan.bas NominalPoin() lines 403-416
      // Only products with an active Promotion record earn points.
      // No promo = no points for that item (no global fallback).
      for (const detail of saleDetails) {
        const promo = await tx.promotion.findFirst({
          where: {
            productId: detail.productId,
            isActive: true,
            startDate: { lte: saleDate },
            endDate: { gte: saleDate },
          },
        });

        if (promo) {
          const pointValue = Number(promo.pointValue);
          if (pointValue > 0) {
            totalPoints += Math.floor(detail.total / pointValue);
          }
        }
      }
    }

    if (totalPoints > 0) {
      // Upsert point balance
      await tx.pointBalance.upsert({
        where: { customerId },
        update: { balance: { increment: totalPoints } },
        create: { customerId, balance: totalPoints },
      });
    }

    return totalPoints;
  }

  // ====================================================================
  // Number generator
  // ====================================================================

  private async generateRedemptionNumber(
    tx: any,
    redemptionDate: Date,
  ): Promise<string> {
    const dateStr = redemptionDate
      .toISOString()
      .slice(0, 10)
      .replace(/-/g, '');
    const prefix = `TP-${dateStr}`;

    const last = await tx.pointRedemption.findFirst({
      where: { referenceNo: { startsWith: prefix } },
      orderBy: { referenceNo: 'desc' },
      select: { referenceNo: true },
    });

    let seq = 1;
    if (last) {
      const lastSeq = parseInt(last.referenceNo.split('-').pop() || '0', 10);
      seq = lastSeq + 1;
    }
    return `${prefix}-${seq.toString().padStart(4, '0')}`;
  }
}
