import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateSupplierDto } from './dto/create-supplier.dto';
import { UpdateSupplierDto } from './dto/update-supplier.dto';
import { QuerySupplierDto } from './dto/query-supplier.dto';

/**
 * Paginated result wrapper.
 */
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
export class SuppliersService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Get paginated list of suppliers with optional filters.
   */
  async findAll(query: QuerySupplierDto, userRole?: string): Promise<PaginatedResult<any>> {
    const { page = 1, limit = 20, search, isActive, sortBy = 'name', sortOrder = 'asc' } = query;

    const skip = (page - 1) * limit;

    // Build where clause
    const where: any = {};

    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { code: { contains: search, mode: 'insensitive' } },
      ];
    }

    if (isActive !== undefined) {
      where.isActive = isActive;
    }

    // Execute queries in parallel
    const [data, total] = await Promise.all([
      this.prisma.supplier.findMany({
        where,
        skip,
        take: limit,
        orderBy: { [sortBy]: sortOrder },
        select: {
          id: true,
          code: true,
          name: true,
          address: true,
          phone: true,
          contactPerson: true,
          creditTermDays: true,
          totalPurchases: true,
          outstandingAp: true,
          isActive: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
      this.prisma.supplier.count({ where }),
    ]);

    const totalPages = Math.ceil(total / limit);

    // DEV-SUP-02: Strip financial fields for non-admin users
    const strippedData = this.isAdminRole(userRole)
      ? data
      : data.map((s) => this.stripSupplierFinancialFields(s));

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

  /**
   * Get a single supplier by ID, including outstanding AP.
   */
  async findOne(id: string, userRole?: string): Promise<any> {
    const supplier = await this.prisma.supplier.findUnique({
      where: { id },
      select: {
        id: true,
        code: true,
        name: true,
        address: true,
        phone: true,
        contactPerson: true,
        creditTermDays: true,
        totalPurchases: true,
        outstandingAp: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!supplier) {
      throw new NotFoundException('Supplier tidak ditemukan');
    }

    // DEV-SUP-02: Strip financial fields for non-admin users
    if (!this.isAdminRole(userRole)) {
      return this.stripSupplierFinancialFields(supplier);
    }

    return supplier;
  }

  /**
   * P1-GAP-13: Get paginated purchase history for a supplier.
   */
  async findPurchaseHistory(
    id: string,
    params: { page: number; limit: number },
  ): Promise<PaginatedResult<any>> {
    // Verify supplier exists
    const supplier = await this.prisma.supplier.findUnique({
      where: { id },
      select: { id: true },
    });

    if (!supplier) {
      throw new NotFoundException('Supplier tidak ditemukan');
    }

    const page = params.page || 1;
    const limit = params.limit || 20;
    const skip = (page - 1) * limit;

    const [data, total] = await Promise.all([
      this.prisma.purchaseHeader.findMany({
        where: { supplierId: id },
        orderBy: { purchaseDate: 'desc' },
        skip,
        take: limit,
        select: {
          id: true,
          invoiceNumber: true,
          purchaseDate: true,
          purchaseType: true,
          total: true,
          settlement: true,
          createdAt: true,
        },
      }),
      this.prisma.purchaseHeader.count({
        where: { supplierId: id },
      }),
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

  /**
   * Create a new supplier.
   */
  /**
   * Auto-generate a supplier code if not provided.
   */
  private async generateSupplierCode(): Promise<string> {
    const count = await this.prisma.supplier.count();
    const seq = String(count + 1).padStart(6, '0');
    return `SUP-${seq}`;
  }

  async create(dto: CreateSupplierDto): Promise<any> {
    // Auto-generate code if not provided
    if (!dto.code) {
      dto.code = await this.generateSupplierCode();
    }

    // Check if code already exists
    const existingSupplier = await this.prisma.supplier.findUnique({
      where: { code: dto.code! },
    });

    if (existingSupplier) {
      throw new ConflictException(
        `Kode supplier "${dto.code!}" sudah digunakan`,
      );
    }

    const supplier = await this.prisma.supplier.create({
      data: {
        code: dto.code!, // guaranteed by auto-gen above
        name: dto.name,
        address: dto.address,
        phone: dto.phone,
        contactPerson: dto.contactPerson,
        creditTermDays: dto.creditTermDays ?? 0,
      },
      select: {
        id: true,
        code: true,
        name: true,
        address: true,
        phone: true,
        contactPerson: true,
        creditTermDays: true,
        totalPurchases: true,
        outstandingAp: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return supplier;
  }

  /**
   * Update an existing supplier.
   */
  async update(id: string, dto: UpdateSupplierDto): Promise<any> {
    // Check if supplier exists
    const existingSupplier = await this.prisma.supplier.findUnique({
      where: { id },
    });

    if (!existingSupplier) {
      throw new NotFoundException('Supplier tidak ditemukan');
    }

    // If updating code, check for conflicts
    if (dto.code && dto.code !== existingSupplier.code) {
      const codeConflict = await this.prisma.supplier.findUnique({
        where: { code: dto.code },
      });

      if (codeConflict) {
        throw new ConflictException(
          `Kode supplier "${dto.code}" sudah digunakan`,
        );
      }
    }

    const supplier = await this.prisma.supplier.update({
      where: { id },
      data: {
        code: dto.code,
        name: dto.name,
        address: dto.address,
        phone: dto.phone,
        contactPerson: dto.contactPerson,
        creditTermDays: dto.creditTermDays,
      },
      select: {
        id: true,
        code: true,
        name: true,
        address: true,
        phone: true,
        contactPerson: true,
        creditTermDays: true,
        totalPurchases: true,
        outstandingAp: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return supplier;
  }

  /**
   * Soft delete a supplier (set isActive = false).
   * Rejects if supplier has outstanding accounts payable.
   */
  async softDelete(id: string): Promise<void> {
    const supplier = await this.prisma.supplier.findUnique({
      where: { id },
    });

    if (!supplier) {
      throw new NotFoundException('Supplier tidak ditemukan');
    }

    // SUP-05: Block deletion if supplier has purchase history (VB6: FrmSupplier delete check)
    const purchaseCount = await this.prisma.purchaseHeader.count({
      where: { supplierId: id },
    });
    if (purchaseCount > 0) {
      throw new ConflictException(
        'Tidak dapat menghapus supplier dengan riwayat pembelian',
      );
    }

    // Prevent deletion if supplier has outstanding AP
    if (supplier.outstandingAp.toNumber() > 0) {
      throw new ConflictException(
        `Tidak dapat menghapus supplier dengan hutang belum lunas sebesar Rp ${supplier.outstandingAp.toNumber().toLocaleString('id-ID')}`,
      );
    }

    await this.prisma.supplier.update({
      where: { id },
      data: { isActive: false },
    });
  }

  // ------------------------------------------------------------------
  // Helpers — role-based field stripping (DEV-SUP-02)
  // ------------------------------------------------------------------

  private isAdminRole(role?: string): boolean {
    return role === 'admin' || role === 'super_admin';
  }

  private stripSupplierFinancialFields(supplier: any): any {
    const { outstandingAp, totalPurchases, ...rest } = supplier;
    return rest;
  }
}
