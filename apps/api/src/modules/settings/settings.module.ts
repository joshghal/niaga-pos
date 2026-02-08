import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { SettingsController } from './settings.controller';
import { SettingsService } from './settings.service';

/**
 * SettingsModule manages application-wide settings.
 * Replaces the VB6 80+ column single-row Setting table with a flexible key-value store.
 *
 * The SettingsService is exported so other modules can inject it to read settings
 * (e.g., company info for invoices, payment config, printer settings).
 */
@Module({
  imports: [PrismaModule],
  controllers: [SettingsController],
  providers: [SettingsService],
  exports: [SettingsService], // Export so other modules can inject it
})
export class SettingsModule {}
