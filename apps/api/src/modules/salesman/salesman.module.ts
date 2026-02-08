import { Module } from '@nestjs/common';
import { SalesmanController } from './salesman.controller';
import { SalesmanService } from './salesman.service';
import { PrismaService } from '../../prisma/prisma.service';

/**
 * Module for managing salesmen/sales personnel.
 * Provides CRUD operations and commission tracking functionality.
 */
@Module({
  controllers: [SalesmanController],
  providers: [SalesmanService, PrismaService],
  exports: [SalesmanService],
})
export class SalesmanModule {}
