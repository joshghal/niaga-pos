import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { PaginatedResult } from '../../common/types/pagination.types';
import { CreateSalesmanDto } from './dto/create-salesman.dto';
import { UpdateSalesmanDto } from './dto/update-salesman.dto';
import { QuerySalesmanDto } from './dto/query-salesman.dto';

/**
 * Interface for commission summary response.
 */
export interface CommissionSummary {
  salesmanId: string;
  salesmanCode: string;
  salesmanName: string;
  totalCommissionEarned: number;
  totalCommissionPaid: number;
  unpaidCommission: number;
}

@Injectable()
export class SalesmanService {
  private readonly logger = new Logger(SalesmanService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Get paginated list of salesmen with optional filtering and search.
   */
  async findAll(query: QuerySalesmanDto): Promise<PaginatedResult<any>> {
    const { page = 1, limit = 20, search, isActive, sortBy = 'name', sortOrder = 'asc' } = query;

    // Build WHERE clause
    const where: Prisma.SalesmanWhereInput = {};

    // Search across code and name
    if (search) {
      where.OR = [
        { code: { contains: search, mode: 'insensitive' } },
        { name: { contains: search, mode: 'insensitive' } },
      ];
    }

    // Filter by active status
    if (isActive !== undefined) {
      where.isActive = isActive;
    }

    // Count total matching records
    const total = await this.prisma.salesman.count({ where });

    // Calculate pagination
    const skip = (page - 1) * limit;
    const totalPages = Math.ceil(total / limit);

    // Fetch paginated data
    const data = await this.prisma.salesman.findMany({
      where,
      orderBy: { [sortBy]: sortOrder },
      skip,
      take: limit,
    });

    return {
      data,
      meta: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    };
  }

  /**
   * Get a single salesman by ID.
   * @throws NotFoundException if salesman doesn't exist
   */
  async findOne(id: string): Promise<any> {
    const salesman = await this.prisma.salesman.findUnique({
      where: { id },
      include: {
        saleHeaders: {
          select: {
            id: true,
            invoiceNumber: true,
            saleDate: true,
            total: true,
            commission: true,
          },
          orderBy: { saleDate: 'desc' },
          take: 10, // Latest 10 sales
        },
        commissionPayments: {
          select: {
            id: true,
            paymentDate: true,
            amount: true,
            operator: true,
          },
          orderBy: { paymentDate: 'desc' },
          take: 10, // Latest 10 payments
        },
      },
    });

    if (!salesman) {
      throw new NotFoundException(`Salesman dengan ID ${id} tidak ditemukan`);
    }

    return salesman;
  }

  /**
   * Create a new salesman.
   * @throws ConflictException if code already exists
   */
  async create(dto: CreateSalesmanDto): Promise<any> {
    try {
      const salesman = await this.prisma.salesman.create({
        data: {
          code: dto.code,
          name: dto.name,
          ...(dto.commissionRate !== undefined && { commissionRate: dto.commissionRate }),
        },
      });

      this.logger.log(`Created salesman: ${salesman.code} - ${salesman.name}`);
      return salesman;
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          `Salesman dengan kode ${dto.code} sudah ada`,
        );
      }
      throw error;
    }
  }

  /**
   * Update an existing salesman.
   * @throws NotFoundException if salesman doesn't exist
   * @throws ConflictException if new code conflicts with existing
   */
  async update(id: string, dto: UpdateSalesmanDto): Promise<any> {
    // Check if salesman exists
    const existing = await this.prisma.salesman.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new NotFoundException(`Salesman dengan ID ${id} tidak ditemukan`);
    }

    try {
      const salesman = await this.prisma.salesman.update({
        where: { id },
        data: {
          ...(dto.code && { code: dto.code }),
          ...(dto.name && { name: dto.name }),
          ...(dto.isActive !== undefined && { isActive: dto.isActive }),
          ...(dto.commissionRate !== undefined && { commissionRate: dto.commissionRate }),
        },
      });

      this.logger.log(`Updated salesman: ${salesman.code} - ${salesman.name}`);
      return salesman;
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          `Salesman dengan kode ${dto.code} sudah ada`,
        );
      }
      throw error;
    }
  }

  /**
   * Soft delete a salesman by setting isActive = false.
   * @throws NotFoundException if salesman doesn't exist
   */
  async softDelete(id: string): Promise<any> {
    const existing = await this.prisma.salesman.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new NotFoundException(`Salesman dengan ID ${id} tidak ditemukan`);
    }

    // DEV-P2-06: UMUM salesman cannot be deleted
    if (existing.code === '0000') {
      throw new BadRequestException('Salesman UMUM tidak bisa dihapus');
    }

    // SALES-03: Block deletion if salesman has sale history (VB6: FrmSalesman.frm:1429-1435)
    const saleCount = await this.prisma.saleHeader.count({
      where: { salesmanId: id },
    });
    if (saleCount > 0) {
      throw new ConflictException(
        'Tidak dapat menghapus salesman dengan riwayat penjualan',
      );
    }

    const salesman = await this.prisma.salesman.update({
      where: { id },
      data: { isActive: false },
    });

    this.logger.log(`Soft deleted salesman: ${salesman.code}`);
    return salesman;
  }

  /**
   * Get commission summary for a salesman.
   * Calculates total earned commission from sales minus paid commissions.
   */
  async getCommissionSummary(id: string): Promise<CommissionSummary> {
    const salesman = await this.prisma.salesman.findUnique({
      where: { id },
      select: {
        id: true,
        code: true,
        name: true,
      },
    });

    if (!salesman) {
      throw new NotFoundException(`Salesman dengan ID ${id} tidak ditemukan`);
    }

    // Get total commission earned from sales
    const salesAggregate = await this.prisma.saleHeader.aggregate({
      where: { salesmanId: id },
      _sum: { commission: true },
    });

    const totalCommissionEarned = Number(salesAggregate._sum.commission || 0);

    // Get total commission paid
    const paymentsAggregate = await this.prisma.commissionPayment.aggregate({
      where: { salesmanId: id },
      _sum: { amount: true },
    });

    const totalCommissionPaid = Number(paymentsAggregate._sum.amount || 0);

    // Calculate unpaid commission
    const unpaidCommission = totalCommissionEarned - totalCommissionPaid;

    return {
      salesmanId: salesman.id,
      salesmanCode: salesman.code,
      salesmanName: salesman.name,
      totalCommissionEarned,
      totalCommissionPaid,
      unpaidCommission,
    };
  }
}
