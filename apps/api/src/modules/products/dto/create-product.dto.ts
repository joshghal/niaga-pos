import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsBoolean,
  IsNumber,
  IsInt,
  IsArray,
  IsUUID,
  ValidateNested,
  MaxLength,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';

/**
 * Nested DTO for creating product price levels.
 */
export class ProductPriceDto {
  @IsInt({ message: 'Level harga harus berupa angka bulat' })
  @Min(1, { message: 'Level harga minimal 1' })
  priceLevel!: number;

  @IsNumber({}, { message: 'Harga jual harus berupa angka' })
  @Min(0, { message: 'Harga jual tidak boleh negatif' })
  sellPrice!: number;

  @IsOptional()
  @IsNumber({}, { message: 'Minimal qty harus berupa angka' })
  @Min(0, { message: 'Minimal qty tidak boleh negatif' })
  minQuantity?: number;
}

/**
 * DTO for creating a new product.
 * Maps to the Product model in Prisma schema.
 */
export class CreateProductDto {
  @IsOptional()
  @IsString({ message: 'Kode barang harus berupa teks' })
  @MaxLength(50, { message: 'Kode barang maksimal 50 karakter' })
  code?: string;

  @IsString({ message: 'Nama barang harus berupa teks' })
  @IsNotEmpty({ message: 'Nama barang tidak boleh kosong' })
  @MaxLength(500, { message: 'Nama barang maksimal 500 karakter' })
  name!: string;

  @IsString({ message: 'Satuan harus berupa teks' })
  @IsNotEmpty({ message: 'Satuan tidak boleh kosong' })
  @MaxLength(50, { message: 'Satuan maksimal 50 karakter' })
  unit!: string;

  @IsOptional()
  @IsString({ message: 'Barcode harus berupa teks' })
  @MaxLength(100, { message: 'Barcode maksimal 100 karakter' })
  barcode?: string;

  @IsOptional()
  @IsInt({ message: 'ID kategori harus berupa angka bulat' })
  categoryId?: number;

  @IsOptional()
  @IsNumber({}, { message: 'Harga beli harus berupa angka' })
  @Min(0, { message: 'Harga beli tidak boleh negatif' })
  purchasePrice?: number;

  @IsOptional()
  @IsNumber({}, { message: 'Harga pokok harus berupa angka' })
  @Min(0, { message: 'Harga pokok tidak boleh negatif' })
  costPrice?: number;

  @IsOptional()
  @IsNumber({}, { message: 'Margin harus berupa angka' })
  margin?: number;

  @IsOptional()
  @IsNumber({}, { message: 'Stok aktual harus berupa angka' })
  stockActual?: number;

  @IsOptional()
  @IsNumber({}, { message: 'Minimal qty jual harus berupa angka' })
  @Min(0, { message: 'Minimal qty jual tidak boleh negatif' })
  minSellQty?: number;

  @IsOptional()
  @IsNumber({}, { message: 'Stok minimum harus berupa angka' })
  @Min(0, { message: 'Stok minimum tidak boleh negatif' })
  minStock?: number;

  @IsOptional()
  @IsNumber({}, { message: 'Stok maksimum harus berupa angka' })
  @Min(0, { message: 'Stok maksimum tidak boleh negatif' })
  maxStock?: number;

  @IsOptional()
  @IsNumber({}, { message: 'Tarif pajak harus berupa angka' })
  @Min(0, { message: 'Tarif pajak tidak boleh negatif' })
  taxRate?: number;

  @IsOptional()
  @IsNumber({}, { message: 'Kubikasi harus berupa angka' })
  @Min(0, { message: 'Kubikasi tidak boleh negatif' })
  cubication?: number;

  @IsOptional()
  @IsNumber({}, { message: 'Komisi harus berupa angka' })
  @Min(0, { message: 'Komisi tidak boleh negatif' })
  commission?: number;

  @IsOptional()
  @IsNumber({}, { message: 'Biaya service harus berupa angka' })
  @Min(0, { message: 'Biaya service tidak boleh negatif' })
  serviceFee?: number;

  @IsOptional()
  @IsBoolean({ message: 'isService harus berupa boolean' })
  isService?: boolean;

  @IsOptional()
  @IsString({ message: 'Kode barang induk harus berupa teks' })
  @MaxLength(50, { message: 'Kode barang induk maksimal 50 karakter' })
  parentProductCode?: string;

  @IsOptional()
  @IsNumber({}, { message: 'Jumlah per pack harus berupa angka' })
  @Min(0, { message: 'Jumlah per pack tidak boleh negatif' })
  packQuantity?: number;

  @IsOptional()
  @IsNumber({}, { message: 'Diskon default harus berupa angka' })
  @Min(0, { message: 'Diskon default tidak boleh negatif' })
  defaultDiscount?: number;

  @IsOptional()
  @IsUUID('4', { message: 'ID supplier default harus berupa UUID' })
  defaultSupplierId?: string;

  @IsOptional()
  @IsString({ message: 'URL gambar harus berupa teks' })
  imageUrl?: string;

  @IsOptional()
  @IsString({ message: 'Grup barang harus berupa teks' })
  @MaxLength(100, { message: 'Grup barang maksimal 100 karakter' })
  productGroup?: string;

  @IsOptional()
  @IsString({ message: 'Deskripsi harus berupa teks' })
  description?: string;

  @IsOptional()
  @IsBoolean({ message: 'isPriceLocked harus berupa boolean' })
  isPriceLocked?: boolean;

  @IsOptional()
  @IsArray({ message: 'Daftar harga harus berupa array' })
  @ValidateNested({ each: true })
  @Type(() => ProductPriceDto)
  prices?: ProductPriceDto[];
}
