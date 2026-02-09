import { Module } from '@nestjs/common';
import { ReturnsService } from './returns.service';
import { ReturnsController } from './returns.controller';
import { SalesModule } from '../sales/sales.module';
import { FinanceModule } from '../finance/finance.module';

@Module({
  imports: [SalesModule, FinanceModule],
  controllers: [ReturnsController],
  providers: [ReturnsService],
  exports: [ReturnsService],
})
export class ReturnsModule {}
