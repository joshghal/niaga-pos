import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsBoolean,
  IsNumber,
  IsInt,
  IsDateString,
  MaxLength,
  Min,
  Max,
} from 'class-validator';

/**
 * DTO for creating a new customer.
 * Maps to the Customer model in Prisma schema.
 */
export class CreateCustomerDto {
  @IsString({ message: 'Kode pelanggan harus berupa teks' })
  @IsNotEmpty({ message: 'Kode pelanggan tidak boleh kosong' })
  @MaxLength(50, { message: 'Kode pelanggan maksimal 50 karakter' })
  code!: string;

  @IsString({ message: 'Nama pelanggan harus berupa teks' })
  @IsNotEmpty({ message: 'Nama pelanggan tidak boleh kosong' })
  @MaxLength(500, { message: 'Nama pelanggan maksimal 500 karakter' })
  name!: string;

  @IsOptional()
  @IsString({ message: 'Alamat harus berupa teks' })
  address?: string;

  @IsOptional()
  @IsString({ message: 'Nomor telepon harus berupa teks' })
  @MaxLength(50, { message: 'Nomor telepon maksimal 50 karakter' })
  phone?: string;

  @IsOptional()
  @IsString({ message: 'Kategori harus berupa teks' })
  @MaxLength(100, { message: 'Kategori maksimal 100 karakter' })
  category?: string;

  @IsOptional()
  @IsInt({ message: 'Tipe harga harus berupa angka bulat' })
  @Min(1, { message: 'Tipe harga minimal 1' })
  priceType?: number;

  @IsOptional()
  @IsNumber({}, { message: 'Total pembelian harus berupa angka' })
  @Min(0, { message: 'Total pembelian tidak boleh negatif' })
  totalPurchases?: number;

  @IsOptional()
  @IsNumber({}, { message: 'Piutang harus berupa angka' })
  @Min(0, { message: 'Piutang tidak boleh negatif' })
  outstandingAr?: number;

  @IsOptional()
  @IsNumber({}, { message: 'Poin harus berupa angka' })
  @Min(0, { message: 'Poin tidak boleh negatif' })
  points?: number;

  @IsOptional()
  @IsNumber({}, { message: 'Saldo deposit harus berupa angka' })
  @Min(0, { message: 'Saldo deposit tidak boleh negatif' })
  depositBalance?: number;

  @IsOptional()
  @IsNumber({}, { message: 'Limit kredit harus berupa angka' })
  @Min(0, { message: 'Limit kredit tidak boleh negatif' })
  creditLimit?: number;

  @IsOptional()
  @IsInt({ message: 'Jangka waktu kredit harus berupa angka bulat' })
  @Min(0, { message: 'Jangka waktu kredit tidak boleh negatif' })
  creditTermDays?: number;

  @IsOptional()
  @IsBoolean({ message: 'excludePoints harus berupa boolean' })
  excludePoints?: boolean;

  @IsOptional()
  @IsString({ message: 'Cabang harus berupa teks' })
  @MaxLength(100, { message: 'Cabang maksimal 100 karakter' })
  branch?: string;

  @IsOptional()
  @IsBoolean({ message: 'isBranch harus berupa boolean' })
  isBranch?: boolean;

  @IsOptional()
  @IsNumber({}, { message: 'Diskon default harus berupa angka' })
  @Min(0, { message: 'Diskon default tidak boleh negatif' })
  @Max(100, { message: 'Diskon default tidak boleh lebih dari 100%' })
  defaultDiscount?: number;

  @IsOptional()
  @IsDateString({}, { message: 'Tanggal bergabung harus berupa format tanggal yang valid' })
  joinDate?: string;

  @IsOptional()
  @IsBoolean({ message: 'isActive harus berupa boolean' })
  isActive?: boolean;
}
