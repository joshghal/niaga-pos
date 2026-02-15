import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { ProductsService } from './products.service';
import { CreateProductDto, ProductPriceDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { QueryProductDto } from './dto/query-product.dto';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ParseUuidPipe } from '../../common/pipes/parse-uuid.pipe';
import { IsArray, IsNotEmpty, IsString, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

/**
 * DTO for the alias creation request body.
 */
class AddAliasDto {
  @IsString({ message: 'Kode alias harus berupa teks' })
  @IsNotEmpty({ message: 'Kode alias tidak boleh kosong' })
  aliasCode!: string;
}

/**
 * DTO for the bulk price update request body.
 */
class UpdatePricesDto {
  @IsArray({ message: 'Daftar harga harus berupa array' })
  @ValidateNested({ each: true })
  @Type(() => ProductPriceDto)
  prices!: ProductPriceDto[];
}

@Controller('products')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  // ------------------------------------------------------------------
  // GET /api/products — paginated list (all authenticated users)
  // ------------------------------------------------------------------
  @Get()
  async findAll(
    @Query() query: QueryProductDto,
    @CurrentUser('role') userRole: string,
  ) {
    return this.productsService.findAll(query, userRole);
  }

  // ------------------------------------------------------------------
  // GET /api/products/next-code?categoryId=X — preview auto-generated code
  // ------------------------------------------------------------------
  @Get('units')
  async getDistinctUnits() {
    const units = await this.productsService.getDistinctUnits();
    return { data: units };
  }

  @Get('next-code')
  async getNextCode(@Query('categoryId') categoryId?: string) {
    const catId = categoryId ? parseInt(categoryId, 10) : undefined;
    if (categoryId && isNaN(catId!)) {
      throw new BadRequestException('categoryId harus berupa angka');
    }
    const code = await this.productsService.generateProductCode(catId);
    return { data: code };
  }

  // ------------------------------------------------------------------
  // GET /api/products/lookup?barcode=X — barcode scan lookup
  // ------------------------------------------------------------------
  @Get('lookup')
  async lookupByBarcode(@Query('barcode') barcode: string) {
    if (!barcode || barcode.trim() === '') {
      throw new BadRequestException('Parameter barcode tidak boleh kosong');
    }

    const product = await this.productsService.findByBarcode(barcode.trim());

    return {
      message: 'Barang ditemukan',
      data: product,
    };
  }

  // ------------------------------------------------------------------
  // GET /api/products/:id — single product detail
  // ------------------------------------------------------------------
  @Get(':id')
  async findOne(
    @Param('id', ParseUuidPipe) id: string,
    @CurrentUser('role') userRole: string,
  ) {
    const product = await this.productsService.findOne(id, userRole);

    return {
      data: product,
    };
  }

  // ------------------------------------------------------------------
  // GET /api/products/:id/fifo-batches — view FIFO queue
  // ------------------------------------------------------------------
  @Get(':id/fifo-batches')
  async getFifoBatches(@Param('id', ParseUuidPipe) id: string) {
    return this.productsService.getFifoBatches(id);
  }

  // ------------------------------------------------------------------
  // POST /api/products — create (admin, super_admin only)
  // ------------------------------------------------------------------
  @Roles(UserRole.admin, UserRole.super_admin)
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() dto: CreateProductDto) {
    const product = await this.productsService.create(dto);

    return {
      message: 'Barang berhasil ditambahkan',
      data: product,
    };
  }

  // ------------------------------------------------------------------
  // PUT /api/products/:id — update (admin, super_admin only)
  // ------------------------------------------------------------------
  @Roles(UserRole.admin, UserRole.super_admin)
  @Put(':id')
  async update(
    @Param('id', ParseUuidPipe) id: string,
    @Body() dto: UpdateProductDto,
  ) {
    const product = await this.productsService.update(id, dto);

    return {
      message: 'Barang berhasil diperbarui',
      data: product,
    };
  }

  // ------------------------------------------------------------------
  // DELETE /api/products/:id — soft delete (admin, super_admin only)
  // ------------------------------------------------------------------
  @Roles(UserRole.admin, UserRole.super_admin)
  @Delete(':id')
  async softDelete(@Param('id', ParseUuidPipe) id: string) {
    return this.productsService.softDelete(id);
  }

  // ------------------------------------------------------------------
  // PUT /api/products/:id/prices — update multi-level prices
  // ------------------------------------------------------------------
  @Roles(UserRole.admin, UserRole.super_admin)
  @Put(':id/prices')
  async updatePrices(
    @Param('id', ParseUuidPipe) id: string,
    @Body() dto: UpdatePricesDto,
  ) {
    const prices = await this.productsService.updatePrices(id, dto.prices);

    return {
      message: 'Harga berhasil diperbarui',
      data: prices,
    };
  }

  // ------------------------------------------------------------------
  // POST /api/products/:id/aliases — add alias
  // ------------------------------------------------------------------
  @Roles(UserRole.admin, UserRole.super_admin)
  @Post(':id/aliases')
  @HttpCode(HttpStatus.CREATED)
  async addAlias(
    @Param('id', ParseUuidPipe) id: string,
    @Body() dto: AddAliasDto,
  ) {
    const alias = await this.productsService.addAlias(id, dto.aliasCode);

    return {
      message: 'Alias berhasil ditambahkan',
      data: alias,
    };
  }

  // ------------------------------------------------------------------
  // DELETE /api/products/:id/aliases/:aliasId — remove alias
  // ------------------------------------------------------------------
  @Roles(UserRole.admin, UserRole.super_admin)
  @Delete(':id/aliases/:aliasId')
  async removeAlias(
    @Param('id', ParseUuidPipe) _id: string,
    @Param('aliasId', ParseIntPipe) aliasId: number,
  ) {
    return this.productsService.removeAlias(aliasId);
  }
}
