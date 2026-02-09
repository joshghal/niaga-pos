import { Module } from '@nestjs/common';
import { ProductsController } from './products.controller';
import { ProductsService } from './products.service';
import { PackagingService } from './packaging.service';

@Module({
  controllers: [ProductsController],
  providers: [ProductsService, PackagingService],
  exports: [ProductsService, PackagingService],
})
export class ProductsModule {}
