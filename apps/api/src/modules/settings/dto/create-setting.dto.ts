import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateSettingDto {
  /**
   * Unique key for the setting.
   * @example "nama_perusahaan"
   */
  @IsString()
  @IsNotEmpty({ message: 'Key tidak boleh kosong' })
  @MaxLength(100, { message: 'Key maksimal 100 karakter' })
  key!: string;

  /**
   * Value of the setting (nullable).
   * @example "PT Centraldata Software"
   */
  @IsString()
  @IsOptional()
  value?: string;

  /**
   * Type of the value (string, number, boolean, json).
   * @example "string"
   */
  @IsString()
  @IsOptional()
  @MaxLength(20, { message: 'Value type maksimal 20 karakter' })
  valueType?: string;

  /**
   * Category for grouping settings.
   * @example "company"
   */
  @IsString()
  @IsNotEmpty({ message: 'Category tidak boleh kosong' })
  @MaxLength(50, { message: 'Category maksimal 50 karakter' })
  category!: string;

  /**
   * Optional description of the setting.
   * @example "Nama perusahaan yang ditampilkan di invoice"
   */
  @IsString()
  @IsOptional()
  description?: string;
}
