import { Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsNotEmpty,
  IsString,
  ValidateNested,
} from 'class-validator';

/**
 * DTO for a single setting update within a bulk update.
 */
export class SettingUpdateItem {
  /**
   * Unique key for the setting.
   * @example "nama_perusahaan"
   */
  @IsString()
  @IsNotEmpty({ message: 'Key tidak boleh kosong' })
  key!: string;

  /**
   * New value for the setting.
   * @example "PT Centraldata Software"
   */
  @IsString()
  @IsNotEmpty({ message: 'Value tidak boleh kosong' })
  value!: string;
}

/**
 * DTO for bulk updating multiple settings at once.
 */
export class BulkUpdateSettingsDto {
  /**
   * Array of settings to update.
   * @example [{ "key": "nama_perusahaan", "value": "PT Centraldata" }]
   */
  @IsArray()
  @ArrayNotEmpty({ message: 'Settings array tidak boleh kosong' })
  @ValidateNested({ each: true })
  @Type(() => SettingUpdateItem)
  settings!: SettingUpdateItem[];
}
