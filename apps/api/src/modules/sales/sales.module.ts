import { Module } from '@nestjs/common';
import { SalesService } from './sales.service';
import { SalesController } from './sales.controller';
import { FifoService } from './fifo.service';
import { FinanceModule } from '../finance/finance.module';
import { SettingsModule } from '../settings/settings.module';
import { LoyaltyModule } from '../loyalty/loyalty.module';
import { ProductsModule } from '../products/products.module';

@Module({
  imports: [FinanceModule, SettingsModule, LoyaltyModule, ProductsModule],
  controllers: [SalesController],
  providers: [SalesService, FifoService],
  exports: [SalesService, FifoService],
})
export class SalesModule {}
