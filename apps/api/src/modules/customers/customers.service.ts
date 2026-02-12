import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateCustomerDto } from './dto/create-customer.dto';
import { UpdateCustomerDto } from './dto/update-customer.dto';
import { QueryCustomerDto } from './dto/query-customer.dto';

/** Standard paginated result envelope. */
export interface PaginatedResult<T> {
  data: T[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

@Injectable()
export class CustomersService {
  private readonly logger = new Logger(CustomersService.name);

  constructor(private readonly prisma: PrismaService) {}

  // ------------------------------------------------------------------
  // findAll — paginated list with search & filter
  // ------------------------------------------------------------------
  async findAll(query: QueryCustomerDto, userRole?: string): Promise<PaginatedResult<any>> {
    const {
      page = 1,
      limit = 20,
      search,
      isActive,
      sortBy = 'name',
      sortOrder = 'asc',
    } = query;

    const skip = (page - 1) * limit;

    // Build where clause
    const where: Prisma.CustomerWhereInput = {};

    // Filter by active status if provided
    if (isActive !== undefined) {
      where.isActive = isActive;
    }

    // Search by name or code (case-insensitive)
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { code: { contains: search, mode: 'insensitive' } },
      ];
    }

    // Execute count and data queries in parallel
    const [total, data] = await Promise.all([
      this.prisma.customer.count({ where }),
      this.prisma.customer.findMany({
        where,
        skip,
        take: limit,
        orderBy: { [sortBy]: sortOrder },
      }),
    ]);

    const totalPages = Math.ceil(total / limit);

    // DEV-CUST-06: Strip financial fields for non-admin users
    const strippedData = this.isAdminRole(userRole)
      ? data
      : data.map((c) => this.stripCustomerFinancialFields(c));

    return {
      data: strippedData,
      meta: {
        total,
        page,
        limit,
        totalPages,
      },
    };
  }

  // ------------------------------------------------------------------
  // findOne — single customer with financial summary
  // ------------------------------------------------------------------
  async findOne(id: string, userRole?: string) {
    const customer = await this.prisma.customer.findUnique({
      where: { id },
      include: {
        pointBalance: true,
      },
    });

    if (!customer) {
      throw new NotFoundException(
        `Pelanggan dengan ID ${id} tidak ditemukan`,
      );
    }

    const result = {
      ...customer,
      financialSummary: {
        outstandingAr: customer.outstandingAr,
        points: customer.points,
        depositBalance: customer.depositBalance,
        creditLimit: customer.creditLimit,
        pointBalance: customer.pointBalance?.balance ?? 0,
      },
    };

    // DEV-CUST-06: Strip financial fields for non-admin users
    if (!this.isAdminRole(userRole)) {
      return this.stripCustomerFinancialFields(result);
    }

    return result;
  }

  // ------------------------------------------------------------------
  // create — new customer
  // ------------------------------------------------------------------
  /**
   * Auto-generate a customer code if not provided.
   */
  private async generateCustomerCode(): Promise<string> {
    const count = await this.prisma.customer.count();
    const seq = String(count + 1).padStart(6, '0');
    return `CST-${seq}`;
  }

  async create(dto: CreateCustomerDto) {
    // Auto-generate code if not provided
    if (!dto.code) {
      dto.code = await this.generateCustomerCode();
    }

    // Check for duplicate code
    const existing = await this.prisma.customer.findUnique({
      where: { code: dto.code! },
    });

    if (existing) {
      throw new ConflictException(
        `Kode pelanggan '${dto.code!}' sudah digunakan`,
      );
    }

    const data: Prisma.CustomerCreateInput = {
      code: dto.code!, // guaranteed by auto-gen above
      name: dto.name,
      address: dto.address,
      phone: dto.phone,
      category: dto.category,
      priceType: dto.priceType,
      totalPurchases: dto.totalPurchases,
      outstandingAr: dto.outstandingAr,
      points: dto.points,
      depositBalance: dto.depositBalance,
      creditLimit: dto.creditLimit,
      creditTermDays: dto.creditTermDays,
      excludePoints: dto.excludePoints,
      branch: dto.branch,
      isBranch: dto.isBranch,
      defaultDiscount: dto.defaultDiscount,
      joinDate: dto.joinDate ? new Date(dto.joinDate) : undefined,
      isActive: dto.isActive,
    };

    return this.prisma.customer.create({ data });
  }

  // ------------------------------------------------------------------
  // update — existing customer
  // ------------------------------------------------------------------
  async update(id: string, dto: UpdateCustomerDto) {
    // Verify customer exists
    const existing = await this.prisma.customer.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new NotFoundException(
        `Pelanggan dengan ID ${id} tidak ditemukan`,
      );
    }

    // DEV-CUST-05: Block changing the code of UMUM customer
    // VB6 ref: FrmPelanggan.frm:1324-1330
    if (existing.code === '0000' && dto.code && dto.code !== '0000') {
      throw new BadRequestException(
        'Kode pelanggan UMUM tidak dapat diubah',
      );
    }

    // If code is being changed, check for duplicates
    if (dto.code && dto.code !== existing.code) {
      const duplicate = await this.prisma.customer.findUnique({
        where: { code: dto.code },
      });

      if (duplicate) {
        throw new ConflictException(
          `Kode pelanggan '${dto.code}' sudah digunakan`,
        );
      }
    }

    const data: Prisma.CustomerUpdateInput = {
      ...dto,
      joinDate: dto.joinDate ? new Date(dto.joinDate) : undefined,
    };

    // Remove joinDate from spread if not provided (avoid setting to undefined)
    if (dto.joinDate === undefined) {
      delete data.joinDate;
    }

    return this.prisma.customer.update({
      where: { id },
      data,
    });
  }

  // ------------------------------------------------------------------
  // softDelete — set isActive = false, reject if has outstanding AR
  // ------------------------------------------------------------------
  async softDelete(id: string) {
    const customer = await this.prisma.customer.findUnique({
      where: { id },
    });

    if (!customer) {
      throw new NotFoundException(
        `Pelanggan dengan ID ${id} tidak ditemukan`,
      );
    }

    // DEV-CUST-05: Block deletion of UMUM customer
    // VB6 ref: FrmPelanggan.frm:1324-1330
    if (customer.code === '0000') {
      throw new BadRequestException(
        'Pelanggan UMUM tidak dapat dihapus',
      );
    }

    // DEV-CUST-02: Block deletion if customer has any sales history
    const salesCount = await this.prisma.saleHeader.count({
      where: { customerId: id },
    });
    if (salesCount > 0) {
      throw new ConflictException(
        `Pelanggan '${customer.name}' tidak dapat dihapus karena memiliki ${salesCount} transaksi penjualan`,
      );
    }

    // Reject deletion if customer has outstanding AR
    if (customer.outstandingAr.toNumber() > 0) {
      throw new ConflictException(
        `Pelanggan '${customer.name}' tidak dapat dihapus karena masih memiliki piutang sebesar ${customer.outstandingAr}`,
      );
    }

    return this.prisma.customer.update({
      where: { id },
      data: { isActive: false },
    });
  }

  // ------------------------------------------------------------------
  // getTransactions — sale headers for this customer, paginated
  // ------------------------------------------------------------------
  async getTransactions(
    id: string,
    query: { page?: number; limit?: number },
  ): Promise<PaginatedResult<any>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    // Verify customer exists
    const customer = await this.prisma.customer.findUnique({
      where: { id },
    });

    if (!customer) {
      throw new NotFoundException(
        `Pelanggan dengan ID ${id} tidak ditemukan`,
      );
    }

    const where: Prisma.SaleHeaderWhereInput = {
      customerId: id,
    };

    const [total, data] = await Promise.all([
      this.prisma.saleHeader.count({ where }),
      this.prisma.saleHeader.findMany({
        where,
        skip,
        take: limit,
        orderBy: { saleDate: 'desc' },
        include: {
          salesman: {
            select: { id: true, name: true, code: true },
          },
        },
      }),
    ]);

    const totalPages = Math.ceil(total / limit);

    return {
      data,
      meta: {
        total,
        page,
        limit,
        totalPages,
      },
    };
  }

  // ------------------------------------------------------------------
  // Helpers — role-based field stripping (DEV-CUST-06)
  // ------------------------------------------------------------------

  private isAdminRole(role?: string): boolean {
    return role === 'admin' || role === 'super_admin';
  }

  private stripCustomerFinancialFields(customer: any): any {
    const {
      outstandingAr,
      creditLimit,
      depositBalance,
      totalPurchases,
      financialSummary,
      ...rest
    } = customer;
    return rest;
  }
}
