import { Module } from '@nestjs/common';
import { ProductsController } from './products.controller';
import { ProductsService } from './products.service';
import { PackagingService } from './packaging.service';
import { PriceResolverService } from './price-resolver.service';

@Module({
  controllers: [ProductsController],
  providers: [ProductsService, PackagingService, PriceResolverService],
  exports: [ProductsService, PackagingService, PriceResolverService],
})
export class ProductsModule {}
