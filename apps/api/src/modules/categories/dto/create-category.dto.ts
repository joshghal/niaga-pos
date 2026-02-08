import { IsNotEmpty, IsOptional, IsString, MaxLength, IsInt } from 'class-validator';

export class CreateCategoryDto {
  /**
   * Kode kategori (unique).
   * @example "ELEC"
   */
  @IsString()
  @IsNotEmpty({ message: 'Kode kategori tidak boleh kosong' })
  @MaxLength(20, { message: 'Kode kategori maksimal 20 karakter' })
  code!: string;

  /**
   * Nama kategori.
   * @example "Elektronik"
   */
  @IsString()
  @IsNotEmpty({ message: 'Nama kategori tidak boleh kosong' })
  @MaxLength(200, { message: 'Nama kategori maksimal 200 karakter' })
  name!: string;

  /**
   * Deskripsi kategori (opsional).
   * @example "Produk elektronik dan aksesoris"
   */
  @IsString()
  @IsOptional()
  description?: string;

  /**
   * ID kategori parent (opsional, untuk sub-kategori).
   * @example 1
   */
  @IsInt({ message: 'ID parent harus berupa angka' })
  @IsOptional()
  parentId?: number;
}
