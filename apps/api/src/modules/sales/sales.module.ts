import { Module } from '@nestjs/common';
import { SalesService } from './sales.service';
import { SalesController } from './sales.controller';
import { FifoService } from './fifo.service';

@Module({
  controllers: [SalesController],
  providers: [SalesService, FifoService],
  exports: [SalesService, FifoService],
})
export class SalesModule {}
