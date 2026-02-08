import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { Roles } from '../../common/decorators/roles.decorator';
import { SettingsService } from './settings.service';
import { CreateSettingDto } from './dto/create-setting.dto';
import { BulkUpdateSettingsDto } from './dto/update-settings.dto';

/**
 * SettingsController manages application-wide settings.
 * Replaces the VB6 80+ column Setting table with a flexible key-value store.
 *
 * Routes:
 * - GET /api/settings — all settings grouped by category (authenticated)
 * - GET /api/settings/company — company info shortcut
 * - GET /api/settings/:category — settings by category
 * - PUT /api/settings — bulk update (admin/super_admin only)
 * - POST /api/settings — create new setting (super_admin only)
 */
@Controller('settings')
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  // ------------------------------------------------------------------
  // GET /api/settings
  // ------------------------------------------------------------------
  /**
   * Retrieve all settings grouped by category.
   * Available to all authenticated users.
   */
  @Get()
  async findAll() {
    const grouped = await this.settingsService.findAll();

    return {
      message: 'Settings berhasil diambil',
      data: grouped,
    };
  }

  // ------------------------------------------------------------------
  // GET /api/settings/company
  // ------------------------------------------------------------------
  /**
   * Retrieve company information settings (category='company').
   * Common shortcut for displaying company info on invoices, receipts, etc.
   */
  @Get('company')
  async getCompanyInfo() {
    const companySettings = await this.settingsService.getCompanyInfo();

    // Transform array to key-value object for easier frontend consumption
    const companyInfo: Record<string, any> = {};
    for (const setting of companySettings) {
      companyInfo[setting.key] = setting.value;
    }

    return {
      message: 'Informasi perusahaan berhasil diambil',
      data: companyInfo,
    };
  }

  // ------------------------------------------------------------------
  // GET /api/settings/:category
  // ------------------------------------------------------------------
  /**
   * Retrieve all settings for a specific category.
   * @param category - Category name (e.g., "payment", "printer", "loyalty").
   */
  @Get(':category')
  async findByCategory(@Param('category') category: string) {
    const settings = await this.settingsService.findByCategory(category);

    return {
      message: `Settings untuk kategori '${category}' berhasil diambil`,
      data: settings,
    };
  }

  // ------------------------------------------------------------------
  // PUT /api/settings
  // ------------------------------------------------------------------
  /**
   * Bulk update multiple settings at once.
   * Requires admin or super_admin role.
   * @param dto - BulkUpdateSettingsDto with array of { key, value } pairs.
   */
  @Roles(UserRole.admin, UserRole.super_admin)
  @Put()
  @HttpCode(HttpStatus.OK)
  async bulkUpdate(@Body() dto: BulkUpdateSettingsDto) {
    const updated = await this.settingsService.bulkUpdate(dto);

    return {
      message: `${updated.length} settings berhasil diperbarui`,
      data: updated,
    };
  }

  // ------------------------------------------------------------------
  // POST /api/settings
  // ------------------------------------------------------------------
  /**
   * Create a new setting.
   * Requires super_admin role (for safety — only superusers can add new keys).
   * @param dto - CreateSettingDto with key, value, valueType, category, description.
   */
  @Roles(UserRole.super_admin)
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() dto: CreateSettingDto) {
    const setting = await this.settingsService.create(dto);

    return {
      message: 'Setting baru berhasil dibuat',
      data: setting,
    };
  }
}
