import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Setting } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateSettingDto } from './dto/create-setting.dto';
import { BulkUpdateSettingsDto } from './dto/update-settings.dto';

/**
 * SettingsService manages application-wide settings stored in the Setting table.
 * Replaces the VB6 80+ column single-row Setting table with a flexible key-value store.
 */
@Injectable()
export class SettingsService {
  private readonly logger = new Logger(SettingsService.name);

  constructor(private readonly prisma: PrismaService) {}

  // ====================================================================
  // Public API
  // ====================================================================

  /**
   * Retrieve all settings grouped by category.
   * @returns Object with category keys and Setting arrays as values.
   * @example { "company": [{ key: "nama_perusahaan", value: "PT X", ... }], ... }
   */
  async findAll(): Promise<Record<string, Setting[]>> {
    const allSettings = await this.prisma.setting.findMany({
      orderBy: [{ category: 'asc' }, { key: 'asc' }],
    });

    // Group by category
    const grouped: Record<string, Setting[]> = {};
    for (const setting of allSettings) {
      if (!grouped[setting.category]) {
        grouped[setting.category] = [];
      }
      grouped[setting.category].push(setting);
    }

    return grouped;
  }

  /**
   * Retrieve all settings for a specific category.
   * @param category - The category name (e.g., "company", "payment", "printer").
   * @returns Array of Settings in that category.
   */
  async findByCategory(category: string): Promise<Setting[]> {
    const settings = await this.prisma.setting.findMany({
      where: { category },
      orderBy: { key: 'asc' },
    });

    return settings;
  }

  /**
   * Retrieve a single setting by its unique key.
   * @param key - The unique key (e.g., "nama_perusahaan").
   * @returns The Setting record.
   * @throws NotFoundException if the key doesn't exist.
   */
  async findByKey(key: string): Promise<Setting> {
    const setting = await this.prisma.setting.findUnique({
      where: { key },
    });

    if (!setting) {
      throw new NotFoundException(`Setting dengan key '${key}' tidak ditemukan`);
    }

    return setting;
  }

  /**
   * Retrieve company information settings (category='company').
   * Common keys: nama_perusahaan, alamat, kota, telepon, npwp, logo_url, etc.
   * @returns Array of company-related Settings.
   */
  async getCompanyInfo(): Promise<Setting[]> {
    return this.findByCategory('company');
  }

  /**
   * Bulk update multiple settings in a single transaction.
   * Only updates existing settings; does NOT create new ones.
   * @param dto - BulkUpdateSettingsDto with an array of { key, value } pairs.
   * @returns Array of updated Settings.
   * @throws BadRequestException if any key doesn't exist.
   */
  async bulkUpdate(dto: BulkUpdateSettingsDto): Promise<Setting[]> {
    const { settings } = dto;

    // Validate all keys exist before updating
    const keys = settings.map((s) => s.key);
    const existing = await this.prisma.setting.findMany({
      where: { key: { in: keys } },
    });

    const existingKeys = new Set(existing.map((s) => s.key));
    const missingKeys = keys.filter((k) => !existingKeys.has(k));

    if (missingKeys.length > 0) {
      throw new BadRequestException(
        `Setting key(s) tidak ditemukan: ${missingKeys.join(', ')}`,
      );
    }

    // Perform bulk update in a transaction
    const updated: Setting[] = [];

    await this.prisma.$transaction(async (tx) => {
      for (const item of settings) {
        const result = await tx.setting.update({
          where: { key: item.key },
          data: { value: item.value },
        });
        updated.push(result);
      }
    });

    this.logger.log(`Bulk updated ${updated.length} settings`);

    return updated;
  }

  /**
   * Create a new setting.
   * @param dto - CreateSettingDto with key, value, valueType, category, description.
   * @returns The newly created Setting.
   * @throws BadRequestException if the key already exists.
   */
  async create(dto: CreateSettingDto): Promise<Setting> {
    // Check for duplicate key
    const existing = await this.prisma.setting.findUnique({
      where: { key: dto.key },
    });

    if (existing) {
      throw new BadRequestException(
        `Setting dengan key '${dto.key}' sudah ada`,
      );
    }

    const setting = await this.prisma.setting.create({
      data: {
        key: dto.key,
        value: dto.value ?? null,
        valueType: dto.valueType ?? 'string',
        category: dto.category,
        description: dto.description ?? null,
      },
    });

    this.logger.log(`Created new setting: ${setting.key} (${setting.category})`);

    return setting;
  }

  // ====================================================================
  // Helper methods
  // ====================================================================

  /**
   * Get a setting value by key with optional default value and type casting.
   * @param key - The unique key.
   * @param defaultValue - Value to return if key doesn't exist or value is null.
   * @returns The value cast to the appropriate type based on valueType.
   * @example getValue('tax_rate', '0') => '11'
   * @example getValue('enable_loyalty', 'false') => 'true'
   */
  async getValue(key: string, defaultValue?: string): Promise<string | null> {
    const setting = await this.prisma.setting.findUnique({
      where: { key },
    });

    if (!setting || setting.value === null) {
      return defaultValue ?? null;
    }

    return setting.value;
  }

  /**
   * Get a typed setting value (number, boolean, JSON).
   * @param key - The unique key.
   * @param defaultValue - Default value if not found.
   * @returns Parsed value based on valueType.
   */
  async getTypedValue<T = any>(key: string, defaultValue?: T): Promise<T> {
    const setting = await this.prisma.setting.findUnique({
      where: { key },
    });

    if (!setting || setting.value === null) {
      return defaultValue as T;
    }

    // Cast based on valueType
    switch (setting.valueType) {
      case 'number':
        return Number(setting.value) as T;
      case 'boolean':
        return (setting.value === 'true' || setting.value === '1') as T;
      case 'json':
        try {
          return JSON.parse(setting.value) as T;
        } catch {
          this.logger.warn(
            `Failed to parse JSON for setting '${key}', returning raw value`,
          );
          return setting.value as T;
        }
      default:
        return setting.value as T;
    }
  }
}
