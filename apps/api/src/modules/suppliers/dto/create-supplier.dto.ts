import {
  IsNotEmpty,
  IsString,
  IsOptional,
  IsInt,
  MaxLength,
  Min,
} from 'class-validator';

/**
 * DTO for creating a new supplier.
 */
export class CreateSupplierDto {
  /**
   * Supplier code (unique identifier).
   * @example "SUP001"
   */
  @IsString({ message: 'Kode supplier harus berupa teks' })
  @IsNotEmpty({ message: 'Kode supplier tidak boleh kosong' })
  @MaxLength(50, { message: 'Kode supplier maksimal 50 karakter' })
  code!: string;

  /**
   * Supplier name.
   * @example "PT. Maju Jaya Sentosa"
   */
  @IsString({ message: 'Nama supplier harus berupa teks' })
  @IsNotEmpty({ message: 'Nama supplier tidak boleh kosong' })
  @MaxLength(500, { message: 'Nama supplier maksimal 500 karakter' })
  name!: string;

  /**
   * Supplier address.
   * @example "Jl. Raya Cibaduyut No. 123, Bandung"
   */
  @IsOptional()
  @IsString({ message: 'Alamat harus berupa teks' })
  address?: string;

  /**
   * Supplier phone number.
   * @example "022-1234567"
   */
  @IsOptional()
  @IsString({ message: 'Nomor telepon harus berupa teks' })
  @MaxLength(50, { message: 'Nomor telepon maksimal 50 karakter' })
  phone?: string;

  /**
   * Contact person name.
   * @example "Budi Santoso"
   */
  @IsOptional()
  @IsString({ message: 'Nama kontak harus berupa teks' })
  @MaxLength(200, { message: 'Nama kontak maksimal 200 karakter' })
  contactPerson?: string;

  /**
   * Credit term in days (0 = cash only).
   * @example 30
   */
  @IsOptional()
  @IsInt({ message: 'Jangka waktu kredit harus berupa angka bulat' })
  @Min(0, { message: 'Jangka waktu kredit tidak boleh negatif' })
  creditTermDays?: number = 0;
}
