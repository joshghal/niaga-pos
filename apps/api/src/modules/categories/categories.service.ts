import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';

/** Category with nested children for tree structure */
export interface CategoryTree {
  id: number;
  code: string;
  name: string;
  description: string | null;
  parentId: number | null;
  createdAt: Date;
  children: CategoryTree[];
  _count: { products: number; customers: number };
}

/** Category detail with product count */
export interface CategoryDetail {
  id: number;
  code: string;
  name: string;
  description: string | null;
  parentId: number | null;
  createdAt: Date;
  children: {
    id: number;
    code: string;
    name: string;
    description: string | null;
  }[];
  _count: {
    products: number;
  };
}

@Injectable()
export class CategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Get all categories as a tree structure.
   * Categories with parentId=null are roots, others are nested children.
   */
  async findAll(): Promise<CategoryTree[]> {
    // Fetch all categories sorted A-Z by name
    const [allCategories, customerCounts] = await Promise.all([
      this.prisma.category.findMany({
        orderBy: { name: 'asc' },
        include: {
          _count: { select: { products: true } },
        },
      }),
      // VB6: Customer.Kategori is free-text matching category name
      this.prisma.customer.groupBy({
        by: ['category'],
        where: { category: { not: null }, isActive: true },
        _count: true,
      }),
    ]);

    // Build customer count lookup by category name
    const customerCountMap = new Map<string, number>();
    for (const row of customerCounts) {
      if (row.category) {
        customerCountMap.set(row.category.toLowerCase(), row._count);
      }
    }

    // Build a map for quick lookup
    const categoryMap = new Map<number, CategoryTree>();
    const rootCategories: CategoryTree[] = [];

    // Initialize all categories with empty children array + customer count
    allCategories.forEach((cat) => {
      categoryMap.set(cat.id, {
        ...cat,
        _count: {
          products: cat._count.products,
          customers: customerCountMap.get(cat.name.toLowerCase()) || 0,
        },
        children: [],
      });
    });

    // Build the tree structure
    allCategories.forEach((cat) => {
      const categoryNode = categoryMap.get(cat.id)!;

      if (cat.parentId === null) {
        // Root category
        rootCategories.push(categoryNode);
      } else {
        // Child category - add to parent's children array
        const parent = categoryMap.get(cat.parentId);
        if (parent) {
          parent.children.push(categoryNode);
        } else {
          // Orphaned category (parent doesn't exist) - treat as root
          rootCategories.push(categoryNode);
        }
      }
    });

    return rootCategories;
  }

  /**
   * Get a single category by ID with children and product count.
   */
  async findOne(id: number): Promise<CategoryDetail> {
    const category = await this.prisma.category.findUnique({
      where: { id },
      include: {
        children: {
          select: {
            id: true,
            code: true,
            name: true,
            description: true,
          },
          orderBy: { name: 'asc' },
        },
        _count: {
          select: { products: true },
        },
      },
    });

    if (!category) {
      throw new NotFoundException(`Kategori dengan ID ${id} tidak ditemukan`);
    }

    return category;
  }

  /**
   * Create a new category.
   */
  async create(dto: CreateCategoryDto) {
    // Check if code already exists
    const existing = await this.prisma.category.findUnique({
      where: { code: dto.code },
    });

    if (existing) {
      throw new ConflictException(
        `Kategori dengan kode "${dto.code}" sudah ada`,
      );
    }

    // If parentId is provided, verify parent exists
    if (dto.parentId) {
      const parent = await this.prisma.category.findUnique({
        where: { id: dto.parentId },
      });

      if (!parent) {
        throw new BadRequestException(
          `Kategori parent dengan ID ${dto.parentId} tidak ditemukan`,
        );
      }
    }

    return this.prisma.category.create({
      data: {
        code: dto.code,
        name: dto.name,
        description: dto.description,
        parentId: dto.parentId,
      },
    });
  }

  /**
   * Update an existing category.
   */
  async update(id: number, dto: UpdateCategoryDto) {
    // Check if category exists
    const existing = await this.prisma.category.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new NotFoundException(`Kategori dengan ID ${id} tidak ditemukan`);
    }

    // If updating code, check for conflicts
    if (dto.code && dto.code !== existing.code) {
      const codeConflict = await this.prisma.category.findUnique({
        where: { code: dto.code },
      });

      if (codeConflict) {
        throw new ConflictException(
          `Kategori dengan kode "${dto.code}" sudah ada`,
        );
      }
    }

    // If updating parentId, verify parent exists and prevent circular reference
    if (dto.parentId !== undefined) {
      if (dto.parentId === id) {
        throw new BadRequestException(
          'Kategori tidak dapat menjadi parent dari dirinya sendiri',
        );
      }

      if (dto.parentId !== null) {
        const parent = await this.prisma.category.findUnique({
          where: { id: dto.parentId },
        });

        if (!parent) {
          throw new BadRequestException(
            `Kategori parent dengan ID ${dto.parentId} tidak ditemukan`,
          );
        }

        // Check if the new parent is a descendant of this category (circular reference)
        if (await this.isDescendant(dto.parentId, id)) {
          throw new BadRequestException(
            'Tidak dapat mengatur parent ke sub-kategori dari kategori ini (circular reference)',
          );
        }
      }
    }

    return this.prisma.category.update({
      where: { id },
      data: {
        code: dto.code,
        name: dto.name,
        description: dto.description,
        parentId: dto.parentId,
      },
    });
  }

  /**
   * Delete a category.
   * Rejects if products exist in this category.
   */
  async remove(id: number) {
    // Check if category exists
    const existing = await this.prisma.category.findUnique({
      where: { id },
      include: {
        _count: {
          select: { products: true },
        },
      },
    });

    if (!existing) {
      throw new NotFoundException(`Kategori dengan ID ${id} tidak ditemukan`);
    }

    // Check if category has products
    if (existing._count.products > 0) {
      throw new ConflictException(
        `Tidak dapat menghapus kategori "${existing.name}" karena masih memiliki ${existing._count.products} produk`,
      );
    }

    // Check if category has children
    const childrenCount = await this.prisma.category.count({
      where: { parentId: id },
    });

    if (childrenCount > 0) {
      throw new ConflictException(
        `Tidak dapat menghapus kategori "${existing.name}" karena masih memiliki ${childrenCount} sub-kategori`,
      );
    }

    // DEV-P2-07: Check customer usage (category field on Customer)
    const customerCount = await this.prisma.customer.count({
      where: { category: existing.name },
    });
    if (customerCount > 0) {
      throw new ConflictException(
        `Tidak dapat menghapus kategori "${existing.name}" karena digunakan oleh ${customerCount} pelanggan`,
      );
    }

    return this.prisma.category.delete({
      where: { id },
    });
  }

  /**
   * Check if categoryId is a descendant of potentialAncestorId.
   * Used to prevent circular references in parent-child relationships.
   */
  private async isDescendant(
    categoryId: number,
    potentialAncestorId: number,
  ): Promise<boolean> {
    let currentId: number | null = categoryId;

    while (currentId !== null) {
      if (currentId === potentialAncestorId) {
        return true;
      }

      const category: { parentId: number | null } | null =
        await this.prisma.category.findUnique({
          where: { id: currentId },
          select: { parentId: true },
        });

      if (!category) {
        break;
      }

      currentId = category.parentId;
    }

    return false;
  }
}
