import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  ParseIntPipe,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { CategoriesService } from './categories.service';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';
import { Roles } from '../../common/decorators/roles.decorator';

@Controller('categories')
export class CategoriesController {
  constructor(private readonly categoriesService: CategoriesService) {}

  /**
   * GET /api/categories
   * Get all categories as a tree structure.
   * Accessible to all authenticated users.
   */
  @Get()
  async findAll() {
    const categories = await this.categoriesService.findAll();
    return {
      message: 'Daftar kategori berhasil diambil',
      data: categories,
    };
  }

  /**
   * GET /api/categories/:id
   * Get a single category by ID with children and product count.
   * Accessible to all authenticated users.
   */
  @Get(':id')
  async findOne(@Param('id', ParseIntPipe) id: number) {
    const category = await this.categoriesService.findOne(id);
    return {
      message: 'Detail kategori berhasil diambil',
      data: category,
    };
  }

  /**
   * POST /api/categories
   * Create a new category.
   * Restricted to admin and super_admin only.
   */
  @Post()
  @Roles(UserRole.admin, UserRole.super_admin)
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() dto: CreateCategoryDto) {
    const category = await this.categoriesService.create(dto);
    return {
      message: 'Kategori berhasil dibuat',
      data: category,
    };
  }

  /**
   * PUT /api/categories/:id
   * Update an existing category.
   * Restricted to admin and super_admin only.
   */
  @Put(':id')
  @Roles(UserRole.admin, UserRole.super_admin)
  @HttpCode(HttpStatus.OK)
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateCategoryDto,
  ) {
    const category = await this.categoriesService.update(id, dto);
    return {
      message: 'Kategori berhasil diperbarui',
      data: category,
    };
  }

  /**
   * DELETE /api/categories/:id
   * Delete a category.
   * Rejects if products exist in this category.
   * Restricted to admin and super_admin only.
   */
  @Delete(':id')
  @Roles(UserRole.admin, UserRole.super_admin)
  @HttpCode(HttpStatus.OK)
  async remove(@Param('id', ParseIntPipe) id: number) {
    await this.categoriesService.remove(id);
    return {
      message: 'Kategori berhasil dihapus',
    };
  }
}
