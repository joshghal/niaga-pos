import { IsString, IsNotEmpty, IsOptional, IsNumber, MaxLength, Min } from 'class-validator';

/**
 * DTO for creating a new salesman.
 * Maps to the Salesman model in Prisma schema.
 */
export class CreateSalesmanDto {
  @IsString({ message: 'Kode salesman harus berupa teks' })
  @IsNotEmpty({ message: 'Kode salesman tidak boleh kosong' })
  @MaxLength(50, { message: 'Kode salesman maksimal 50 karakter' })
  code!: string;

  @IsString({ message: 'Nama salesman harus berupa teks' })
  @IsNotEmpty({ message: 'Nama salesman tidak boleh kosong' })
  @MaxLength(200, { message: 'Nama salesman maksimal 200 karakter' })
  name!: string;

  @IsOptional()
  @IsNumber({}, { message: 'commissionRate harus berupa angka' })
  @Min(0, { message: 'commissionRate tidak boleh negatif' })
  commissionRate?: number;
}
