import { IsString, IsNotEmpty, MaxLength } from 'class-validator';

/**
 * DTO for creating a new salesman.
 * Maps to the Salesman model in Prisma schema.
 */
export class CreateSalesmanDto {
  /**
   * Unique salesman code (e.g., "SM001", "SLS-A").
   * @example "SM001"
   */
  @IsString({ message: 'Kode salesman harus berupa teks' })
  @IsNotEmpty({ message: 'Kode salesman tidak boleh kosong' })
  @MaxLength(50, { message: 'Kode salesman maksimal 50 karakter' })
  code!: string;

  /**
   * Salesman full name.
   * @example "Ahmad Wijaya"
   */
  @IsString({ message: 'Nama salesman harus berupa teks' })
  @IsNotEmpty({ message: 'Nama salesman tidak boleh kosong' })
  @MaxLength(200, { message: 'Nama salesman maksimal 200 karakter' })
  name!: string;
}
