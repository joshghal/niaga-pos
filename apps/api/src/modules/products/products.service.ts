import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateProductDto, ProductPriceDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { QueryProductDto } from './dto/query-product.dto';

/** Shape returned by paginated queries (mirrors @kompres/shared PaginatedResult). */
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
export class ProductsService {
  private readonly logger = new Logger(ProductsService.name);

  constructor(private readonly prisma: PrismaService) {}

  // ====================================================================
  // findAll — paginated list with search/filter
  // ====================================================================

  async findAll(query: QueryProductDto, userRole?: string): Promise<PaginatedResult<any>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    // Build where clause — default to active products only
    const where: Prisma.ProductWhereInput = {
      isActive: query.isActive !== undefined ? query.isActive : true,
    };

    // Search by name or code (case-insensitive)
    if (query.search) {
      where.OR = [
        { name: { contains: query.search, mode: 'insensitive' } },
        { code: { contains: query.search, mode: 'insensitive' } },
        { barcode: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    // Filter by category
    if (query.categoryId !== undefined) {
      where.categoryId = query.categoryId;
    }

    // Build orderBy
    const sortBy = query.sortBy ?? 'createdAt';
    const sortOrder = query.sortOrder ?? 'asc';
    const orderBy: Prisma.ProductOrderByWithRelationInput = {
      [sortBy]: sortOrder,
    };

    const [data, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        orderBy,
        skip,
        take: limit,
        include: {
          category: { select: { id: true, code: true, name: true } },
          defaultSupplier: { select: { id: true, code: true, name: true } },
          prices: {
            orderBy: { priceLevel: 'asc' },
          },
        },
      }),
      this.prisma.product.count({ where }),
    ]);

    // Flatten prices[] → sellPrice1-4, then strip cost fields for non-admin
    const mapped = data.map((p) => this.flattenPrices(p));
    const strippedData = this.isAdminRole(userRole)
      ? mapped
      : mapped.map((p) => this.stripProductCostFields(p));

    return {
      data: strippedData,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  // ====================================================================
  // findOne — single product with prices, aliases, FIFO batches
  // ====================================================================

  async findOne(id: string, userRole?: string) {
    const product = await this.prisma.product.findUnique({
      where: { id },
      include: {
        category: { select: { id: true, code: true, name: true } },
        prices: { orderBy: { priceLevel: 'asc' } },
        aliases: true,
      },
    });

    if (!product) {
      throw new NotFoundException(`Barang dengan ID ${id} tidak ditemukan`);
    }

    const flat = this.flattenPrices(product);

    // DEV-PROD-05: Strip cost/margin fields for non-admin users
    if (!this.isAdminRole(userRole)) {
      return this.stripProductCostFields(flat);
    }

    return flat;
  }

  // ====================================================================
  // findByBarcode — lookup by barcode OR alias_code
  // ====================================================================

  async findByBarcode(barcode: string) {
    // 1. Try direct barcode match on products table
    let product = await this.prisma.product.findFirst({
      where: {
        barcode,
        isActive: true,
      },
      include: {
        category: { select: { id: true, code: true, name: true } },
        prices: { orderBy: { priceLevel: 'asc' } },
        aliases: true,
      },
    });

    if (product) {
      return this.flattenPrices(product);
    }

    // 2. Try alias lookup
    const alias = await this.prisma.productAlias.findUnique({
      where: { aliasCode: barcode },
      include: {
        product: {
          include: {
            category: { select: { id: true, code: true, name: true } },
            prices: { orderBy: { priceLevel: 'asc' } },
            aliases: true,
          },
        },
      },
    });

    if (alias && alias.product.isActive) {
      return this.flattenPrices(alias.product);
    }

    // 3. Try code match
    product = await this.prisma.product.findFirst({
      where: {
        code: barcode,
        isActive: true,
      },
      include: {
        category: { select: { id: true, code: true, name: true } },
        prices: { orderBy: { priceLevel: 'asc' } },
        aliases: true,
      },
    });

    if (product) {
      return this.flattenPrices(product);
    }

    // 4. Try last 4 digits of barcode/code (VB6: scanner partial match)
    if (barcode.length >= 4) {
      const last4 = barcode.slice(-4);
      product = await this.prisma.product.findFirst({
        where: {
          isActive: true,
          OR: [
            { barcode: { endsWith: last4 } },
            { code: { endsWith: last4 } },
          ],
        },
        include: {
          category: { select: { id: true, code: true, name: true } },
          prices: { orderBy: { priceLevel: 'asc' } },
          aliases: true,
        },
      });
      if (product) return this.flattenPrices(product);
    }

    // 5. EAN13 barcode: trim check digit and retry (VB6: FrmPenjualan scanner handler)
    if (barcode.length === 13) {
      const trimmed = barcode.slice(0, 12);
      product = await this.prisma.product.findFirst({
        where: {
          isActive: true,
          OR: [
            { barcode: trimmed },
            { code: trimmed },
          ],
        },
        include: {
          category: { select: { id: true, code: true, name: true } },
          prices: { orderBy: { priceLevel: 'asc' } },
          aliases: true,
        },
      });
      if (product) return this.flattenPrices(product);
    }

    throw new NotFoundException(
      `Barang dengan barcode/kode "${barcode}" tidak ditemukan`,
    );
  }

  // ====================================================================
  // getFifoBatches — FIFO queue for a product (purchase_details where remaining > 0)
  // ====================================================================

  async getFifoBatches(productId: string) {
    // Verify product exists
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
      select: { id: true, code: true, name: true },
    });

    if (!product) {
      throw new NotFoundException(
        `Barang dengan ID ${productId} tidak ditemukan`,
      );
    }

    const batches = await this.prisma.purchaseDetail.findMany({
      where: {
        productId,
        remaining: { gt: 0 },
      },
      orderBy: [
        { purchaseDate: 'asc' },
        { purchaseTime: 'asc' },
      ],
      select: {
        id: true,
        purchasePrice: true,
        quantity: true,
        remaining: true,
        discount1: true,
        discount2: true,
        discount3: true,
        discount4: true,
        taxPct: true,
        purchaseDate: true,
        purchaseTime: true,
        origin: true,
        purchaseHeader: {
          select: {
            invoiceNumber: true,
            supplier: {
              select: { code: true, name: true },
            },
          },
        },
      },
    });

    return {
      product,
      batches,
      totalRemaining: batches.reduce(
        (sum, b) => sum + Number(b.remaining),
        0,
      ),
    };
  }

  // ====================================================================
  // create — create product + optional prices in a transaction
  // ====================================================================

  /**
   * Auto-generate a product code based on category code + incremental number.
   * Example: category code "0002", next product = "00020001", then "00020002", etc.
   * Falls back to "PRD-XXXXXX" if no categoryId provided.
   */
  async generateProductCode(categoryId?: number): Promise<string> {
    if (categoryId === undefined) {
      const count = await this.prisma.product.count();
      const seq = String(count + 1).padStart(6, '0');
      return `PRD-${seq}`;
    }

    const category = await this.prisma.category.findUnique({
      where: { id: categoryId },
      select: { code: true },
    });

    if (!category) {
      throw new BadRequestException(
        `Kategori dengan ID ${categoryId} tidak ditemukan`,
      );
    }

    const prefix = category.code;

    // Find the highest existing product code with this category prefix
    const lastProduct = await this.prisma.product.findFirst({
      where: {
        code: { startsWith: prefix },
      },
      orderBy: { code: 'desc' },
      select: { code: true },
    });

    let nextSeq = 1;
    if (lastProduct) {
      const suffix = lastProduct.code.substring(prefix.length);
      const parsed = parseInt(suffix, 10);
      if (!isNaN(parsed)) {
        nextSeq = parsed + 1;
      }
    }

    return `${prefix}${String(nextSeq).padStart(4, '0')}`;
  }

  async getDistinctUnits(): Promise<string[]> {
    const results = await this.prisma.product.findMany({
      select: { unit: true },
      distinct: ['unit'],
      orderBy: { unit: 'asc' },
    });
    return results.map((r) => r.unit);
  }

  async create(dto: CreateProductDto) {
    // Always auto-generate code from category — never user-supplied
    dto.code = await this.generateProductCode(dto.categoryId);

    // Check for duplicate code
    const existing = await this.prisma.product.findUnique({
      where: { code: dto.code! },
    });

    if (existing) {
      throw new ConflictException(
        `Kode barang "${dto.code!}" sudah digunakan`,
      );
    }

    // Check for duplicate barcode if provided
    if (dto.barcode) {
      const barcodeExists = await this.prisma.product.findFirst({
        where: { barcode: dto.barcode },
      });

      if (barcodeExists) {
        throw new ConflictException(
          `Barcode "${dto.barcode}" sudah digunakan oleh barang ${barcodeExists.code}`,
        );
      }
    }

    // Validate category exists if provided
    if (dto.categoryId !== undefined) {
      const category = await this.prisma.category.findUnique({
        where: { id: dto.categoryId },
      });

      if (!category) {
        throw new BadRequestException(
          `Kategori dengan ID ${dto.categoryId} tidak ditemukan`,
        );
      }
    }

    // Validate parentProductCode exists
    if (dto.parentProductCode) {
      const parent = await this.prisma.product.findUnique({
        where: { code: dto.parentProductCode },
        select: { code: true },
      });
      if (!parent) {
        throw new BadRequestException(
          `Kode Kemasan "${dto.parentProductCode}" tidak terdaftar`,
        );
      }
    }

    const { prices, ...productData } = dto;
    const code = productData.code!; // guaranteed by auto-gen above

    return this.prisma.$transaction(async (tx) => {
      const product = await tx.product.create({
        data: {
          code,
          name: productData.name,
          unit: productData.unit,
          barcode: productData.barcode,
          description: productData.description,
          categoryId: productData.categoryId,
          productGroup: productData.productGroup,
          purchasePrice: productData.purchasePrice ?? 0,
          costPrice: productData.costPrice ?? 0,
          margin: productData.margin ?? 0,
          stockActual: productData.stockActual ?? 0,
          minSellQty: productData.minSellQty ?? 0,
          minStock: productData.minStock ?? 0,
          maxStock: productData.maxStock ?? 0,
          taxRate: productData.taxRate ?? 0,
          cubication: productData.cubication ?? 0,
          commission: productData.commission ?? 0,
          serviceFee: productData.serviceFee ?? 0,
          isService: productData.isService ?? false,
          parentProductCode: productData.parentProductCode,
          packQuantity: productData.packQuantity ?? 1,
          defaultDiscount: productData.defaultDiscount ?? 0,
          defaultSupplierId: productData.defaultSupplierId,
          imageUrl: productData.imageUrl,
          isPriceLocked: productData.isPriceLocked ?? false,
        },
      });

      // Create price levels if provided
      if (prices && prices.length > 0) {
        await tx.productPrice.createMany({
          data: prices.map((p) => ({
            productId: product.id,
            priceLevel: p.priceLevel,
            sellPrice: p.sellPrice,
            minQuantity: p.minQuantity ?? 0,
          })),
        });
      }

      // Return product with prices
      return tx.product.findUnique({
        where: { id: product.id },
        include: {
          category: { select: { id: true, code: true, name: true } },
          prices: { orderBy: { priceLevel: 'asc' } },
          aliases: true,
        },
      });
    });
  }

  // ====================================================================
  // update — update product, upsert prices
  // ====================================================================

  async update(id: string, dto: UpdateProductDto) {
    const existing = await this.prisma.product.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new NotFoundException(`Barang dengan ID ${id} tidak ditemukan`);
    }

    // Code is auto-generated, stockActual/costPrice are system-managed — strip from update DTO
    delete dto.code;
    delete dto.stockActual;
    delete dto.costPrice;

    // Check for duplicate barcode if changing
    if (dto.barcode && dto.barcode !== existing.barcode) {
      const barcodeExists = await this.prisma.product.findFirst({
        where: {
          barcode: dto.barcode,
          id: { not: id },
        },
      });

      if (barcodeExists) {
        throw new ConflictException(
          `Barcode "${dto.barcode}" sudah digunakan oleh barang ${barcodeExists.code}`,
        );
      }
    }

    // Validate category exists if changing
    if (dto.categoryId !== undefined) {
      const category = await this.prisma.category.findUnique({
        where: { id: dto.categoryId },
      });

      if (!category) {
        throw new BadRequestException(
          `Kategori dengan ID ${dto.categoryId} tidak ditemukan`,
        );
      }
    }

    // Validate parentProductCode exists if changing
    if (dto.parentProductCode) {
      const parent = await this.prisma.product.findUnique({
        where: { code: dto.parentProductCode },
        select: { code: true },
      });
      if (!parent) {
        throw new BadRequestException(
          `Kode Kemasan "${dto.parentProductCode}" tidak terdaftar`,
        );
      }
    }

    const { prices, ...productData } = dto;

    return this.prisma.$transaction(async (tx) => {
      // Update product fields
      await tx.product.update({
        where: { id },
        data: {
          ...(productData.name !== undefined && { name: productData.name }),
          ...(productData.unit !== undefined && { unit: productData.unit }),
          ...(productData.barcode !== undefined && { barcode: productData.barcode }),
          ...(productData.description !== undefined && { description: productData.description }),
          ...(productData.categoryId !== undefined && { categoryId: productData.categoryId }),
          ...(productData.productGroup !== undefined && { productGroup: productData.productGroup }),
          ...(productData.purchasePrice !== undefined && { purchasePrice: productData.purchasePrice }),
          ...(productData.margin !== undefined && { margin: productData.margin }),
          ...(productData.minSellQty !== undefined && { minSellQty: productData.minSellQty }),
          ...(productData.minStock !== undefined && { minStock: productData.minStock }),
          ...(productData.maxStock !== undefined && { maxStock: productData.maxStock }),
          ...(productData.taxRate !== undefined && { taxRate: productData.taxRate }),
          ...(productData.cubication !== undefined && { cubication: productData.cubication }),
          ...(productData.commission !== undefined && { commission: productData.commission }),
          ...(productData.serviceFee !== undefined && { serviceFee: productData.serviceFee }),
          ...(productData.isService !== undefined && { isService: productData.isService }),
          ...(productData.parentProductCode !== undefined && { parentProductCode: productData.parentProductCode }),
          ...(productData.packQuantity !== undefined && { packQuantity: productData.packQuantity }),
          ...(productData.defaultDiscount !== undefined && { defaultDiscount: productData.defaultDiscount }),
          ...(productData.defaultSupplierId !== undefined && { defaultSupplierId: productData.defaultSupplierId }),
          ...(productData.imageUrl !== undefined && { imageUrl: productData.imageUrl }),
          ...(productData.isPriceLocked !== undefined && { isPriceLocked: productData.isPriceLocked }),
        },
      });

      // Upsert prices if provided
      if (prices && prices.length > 0) {
        for (const p of prices) {
          await tx.productPrice.upsert({
            where: {
              productId_priceLevel: {
                productId: id,
                priceLevel: p.priceLevel,
              },
            },
            create: {
              productId: id,
              priceLevel: p.priceLevel,
              sellPrice: p.sellPrice,
              minQuantity: p.minQuantity ?? 0,
            },
            update: {
              sellPrice: p.sellPrice,
              minQuantity: p.minQuantity ?? 0,
            },
          });
        }
      }

      return tx.product.findUnique({
        where: { id },
        include: {
          category: { select: { id: true, code: true, name: true } },
          prices: { orderBy: { priceLevel: 'asc' } },
          aliases: true,
        },
      });
    });
  }

  // ====================================================================
  // softDelete — set isActive = false
  // ====================================================================

  async softDelete(id: string) {
    const product = await this.prisma.product.findUnique({
      where: { id },
    });

    if (!product) {
      throw new NotFoundException(`Barang dengan ID ${id} tidak ditemukan`);
    }

    if (!product.isActive) {
      throw new BadRequestException(
        `Barang "${product.code}" sudah dinonaktifkan sebelumnya`,
      );
    }

    // Check for existing transactions
    const [saleCount, purchaseCount] = await Promise.all([
      this.prisma.saleDetail.count({ where: { productId: id } }),
      this.prisma.purchaseDetail.count({ where: { productId: id } }),
    ]);

    if (saleCount > 0 || purchaseCount > 0) {
      throw new BadRequestException(
        `Barang "${product.code}" tidak bisa dihapus karena sudah ada transaksi (${saleCount} penjualan, ${purchaseCount} pembelian)`,
      );
    }

    await this.prisma.product.update({
      where: { id },
      data: { isActive: false },
    });

    // DEV-P1-03: Clear packaging references on child products
    await this.prisma.product.updateMany({
      where: { parentProductCode: product.code },
      data: { parentProductCode: null, packQuantity: 1 },
    });

    return {
      message: `Barang "${product.code} - ${product.name}" berhasil dinonaktifkan`,
    };
  }

  // ====================================================================
  // updatePrices — upsert multiple price levels
  // ====================================================================

  async updatePrices(productId: string, prices: ProductPriceDto[]) {
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
    });

    if (!product) {
      throw new NotFoundException(
        `Barang dengan ID ${productId} tidak ditemukan`,
      );
    }

    return this.prisma.$transaction(async (tx) => {
      for (const p of prices) {
        await tx.productPrice.upsert({
          where: {
            productId_priceLevel: {
              productId,
              priceLevel: p.priceLevel,
            },
          },
          create: {
            productId,
            priceLevel: p.priceLevel,
            sellPrice: p.sellPrice,
            minQuantity: p.minQuantity ?? 0,
          },
          update: {
            sellPrice: p.sellPrice,
            minQuantity: p.minQuantity ?? 0,
          },
        });
      }

      return tx.productPrice.findMany({
        where: { productId },
        orderBy: { priceLevel: 'asc' },
      });
    });
  }

  // ====================================================================
  // addAlias — add a barcode alias for a product
  // ====================================================================

  async addAlias(productId: string, aliasCode: string) {
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
    });

    if (!product) {
      throw new NotFoundException(
        `Barang dengan ID ${productId} tidak ditemukan`,
      );
    }

    // Check alias uniqueness
    const existingAlias = await this.prisma.productAlias.findUnique({
      where: { aliasCode },
      include: { product: { select: { code: true, name: true } } },
    });

    if (existingAlias) {
      throw new ConflictException(
        `Kode alias "${aliasCode}" sudah digunakan oleh barang ${existingAlias.product.code} - ${existingAlias.product.name}`,
      );
    }

    // Also check it doesn't collide with an existing product barcode
    const barcodeProduct = await this.prisma.product.findFirst({
      where: { barcode: aliasCode },
    });

    if (barcodeProduct) {
      throw new ConflictException(
        `Kode "${aliasCode}" sudah digunakan sebagai barcode barang ${barcodeProduct.code}`,
      );
    }

    return this.prisma.productAlias.create({
      data: {
        productId,
        aliasCode,
      },
    });
  }

  // ====================================================================
  // removeAlias — remove a barcode alias
  // ====================================================================

  async removeAlias(aliasId: number) {
    const alias = await this.prisma.productAlias.findUnique({
      where: { id: aliasId },
    });

    if (!alias) {
      throw new NotFoundException(
        `Alias dengan ID ${aliasId} tidak ditemukan`,
      );
    }

    await this.prisma.productAlias.delete({
      where: { id: aliasId },
    });

    return {
      message: `Alias "${alias.aliasCode}" berhasil dihapus`,
    };
  }

  // ====================================================================
  // Helpers — role-based field stripping (DEV-PROD-05)
  // ====================================================================

  private isAdminRole(role?: string): boolean {
    return role === 'admin' || role === 'super_admin';
  }

  private stripProductCostFields(product: any): any {
    const { purchasePrice, costPrice, margin, ...rest } = product;
    return rest;
  }

  /** Flatten prices[] into sellPrice1-4 fields (VB6 Harga_Jual pattern). */
  private flattenPrices(product: any): any {
    if (!product?.prices) return product;
    const prices: any[] = product.prices;
    return {
      ...product,
      sellPrice1: prices.find((p: any) => p.priceLevel === 1)?.sellPrice ?? '0',
      sellPrice2: prices.find((p: any) => p.priceLevel === 2)?.sellPrice ?? '0',
      sellPrice3: prices.find((p: any) => p.priceLevel === 3)?.sellPrice ?? '0',
      sellPrice4: prices.find((p: any) => p.priceLevel === 4)?.sellPrice ?? '0',
    };
  }
}
