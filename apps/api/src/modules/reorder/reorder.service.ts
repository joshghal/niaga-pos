import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import {
  ReorderSuggestionDto,
  ReorderCalculateDto,
  ReorderMovementDto,
  ReorderHistoryDto,
} from './dto/reorder-filter.dto';
import { SaveReorderDto } from './dto/save-reorder.dto';

@Injectable()
export class ReorderService {
  constructor(private readonly prisma: PrismaService) {}

  async getSuggestions(dto: ReorderSuggestionDto) {
    const where: Prisma.ProductWhereInput = {
      isActive: true,
      isService: false,
    };

    if (!dto.showAll) {
      where.minStock = { gt: 0 };
      where.stockActual = { lte: this.prisma.$queryRaw`"min_stock"` as any };
    }

    if (dto.supplierId) where.defaultSupplierId = dto.supplierId;
    if (dto.categoryId) where.categoryId = dto.categoryId;

    // Use raw query for the stock <= minStock filter since Prisma can't compare two columns
    if (!dto.showAll) {
      const suppFilter = dto.supplierId
        ? Prisma.sql`AND p."default_supplier_id" = ${dto.supplierId}::uuid`
        : Prisma.empty;
      const catFilter = dto.categoryId
        ? Prisma.sql`AND p."category_id" = ${dto.categoryId}`
        : Prisma.empty;

      const rows = await this.prisma.$queryRaw<any[]>`
        SELECT
          p."id" as "productId",
          p."code" as "productCode",
          p."name" as "productName",
          p."stock_actual" as "currentStock",
          p."min_stock" as "minStock",
          p."max_stock" as "maxStock",
          p."unit",
          p."purchase_price" as "purchasePrice",
          p."order_qty" as "orderQty",
          s."code" as "supplierCode",
          c."name" as "categoryName"
        FROM "products" p
        LEFT JOIN "suppliers" s ON s."id" = p."default_supplier_id"
        LEFT JOIN "categories" c ON c."id" = p."category_id"
        WHERE p."is_active" = true
          AND p."is_service" = false
          AND p."min_stock" > 0
          AND p."stock_actual" <= p."min_stock"
          ${suppFilter}
          ${catFilter}
        ORDER BY p."code"
      `;

      return rows.map((r) => ({
        ...r,
        currentStock: Number(r.currentStock),
        minStock: Number(r.minStock),
        maxStock: Number(r.maxStock),
        purchasePrice: Number(r.purchasePrice),
        orderQty: Number(r.orderQty),
      }));
    }

    // showAll=true: return all active non-service products
    const suppFilter = dto.supplierId
      ? Prisma.sql`AND p."default_supplier_id" = ${dto.supplierId}::uuid`
      : Prisma.empty;
    const catFilter = dto.categoryId
      ? Prisma.sql`AND p."category_id" = ${dto.categoryId}`
      : Prisma.empty;

    const rows = await this.prisma.$queryRaw<any[]>`
      SELECT
        p."id" as "productId",
        p."code" as "productCode",
        p."name" as "productName",
        p."stock_actual" as "currentStock",
        p."min_stock" as "minStock",
        p."max_stock" as "maxStock",
        p."unit",
        p."purchase_price" as "purchasePrice",
        p."order_qty" as "orderQty",
        s."code" as "supplierCode",
        c."name" as "categoryName"
      FROM "products" p
      LEFT JOIN "suppliers" s ON s."id" = p."default_supplier_id"
      LEFT JOIN "categories" c ON c."id" = p."category_id"
      WHERE p."is_active" = true
        AND p."is_service" = false
        ${suppFilter}
        ${catFilter}
      ORDER BY p."code"
    `;

    return rows.map((r) => ({
      ...r,
      currentStock: Number(r.currentStock),
      minStock: Number(r.minStock),
      maxStock: Number(r.maxStock),
      purchasePrice: Number(r.purchasePrice),
      orderQty: Number(r.orderQty),
    }));
  }

  async calculate(dto: ReorderCalculateDto) {
    if (dto.method === 'movement' && (!dto.dateFrom || !dto.dateTo)) {
      throw new BadRequestException(
        'dateFrom and dateTo required for movement method',
      );
    }

    const suppFilter = dto.supplierId
      ? Prisma.sql`AND p."default_supplier_id" = ${dto.supplierId}::uuid`
      : Prisma.empty;
    const catFilter = dto.categoryId
      ? Prisma.sql`AND p."category_id" = ${dto.categoryId}`
      : Prisma.empty;
    const stockFilter = !dto.showAll
      ? Prisma.sql`AND p."min_stock" > 0 AND p."stock_actual" <= p."min_stock"`
      : Prisma.empty;

    if (dto.method === 'stockMax') {
      const rows = await this.prisma.$queryRaw<any[]>`
        SELECT
          p."id" as "productId",
          p."code" as "productCode",
          p."name" as "productName",
          p."stock_actual" as "currentStock",
          p."min_stock" as "minStock",
          p."max_stock" as "maxStock",
          p."unit",
          p."purchase_price" as "purchasePrice",
          CASE
            WHEN p."max_stock" > 0 THEN GREATEST(p."max_stock" - p."stock_actual", 0)
            ELSE 0
          END as "orderQty",
          s."code" as "supplierCode",
          c."name" as "categoryName"
        FROM "products" p
        LEFT JOIN "suppliers" s ON s."id" = p."default_supplier_id"
        LEFT JOIN "categories" c ON c."id" = p."category_id"
        WHERE p."is_active" = true
          AND p."is_service" = false
          ${stockFilter}
          ${suppFilter}
          ${catFilter}
        ORDER BY p."code"
      `;

      return rows.map((r) => ({
        ...r,
        currentStock: Number(r.currentStock),
        minStock: Number(r.minStock),
        maxStock: Number(r.maxStock),
        purchasePrice: Number(r.purchasePrice),
        orderQty: Number(r.orderQty),
      }));
    }

    // method === 'movement'
    const dateFrom = new Date(dto.dateFrom!);
    const dateTo = new Date(dto.dateTo!);

    const rows = await this.prisma.$queryRaw<any[]>`
      SELECT
        p."id" as "productId",
        p."code" as "productCode",
        p."name" as "productName",
        p."stock_actual" as "currentStock",
        p."min_stock" as "minStock",
        p."max_stock" as "maxStock",
        p."unit",
        p."purchase_price" as "purchasePrice",
        COALESCE(pin.total_in, 0) - COALESCE(pret.total_ret, 0) as "movementIn",
        COALESCE(sout.total_out, 0) as "movementOut",
        CASE
          WHEN COALESCE(sout.total_out, 0) > p."stock_actual"
            THEN COALESCE(sout.total_out, 0) - p."stock_actual"
          ELSE 0
        END as "orderQty",
        s."code" as "supplierCode",
        c."name" as "categoryName"
      FROM "products" p
      LEFT JOIN "suppliers" s ON s."id" = p."default_supplier_id"
      LEFT JOIN "categories" c ON c."id" = p."category_id"
      LEFT JOIN LATERAL (
        SELECT SUM(pd."quantity") as total_in
        FROM "purchase_details" pd
        JOIN "purchase_headers" ph ON ph."id" = pd."purchase_header_id"
        WHERE pd."product_id" = p."id"
          AND ph."purchase_date" >= ${dateFrom}
          AND ph."purchase_date" <= ${dateTo}
      ) pin ON true
      LEFT JOIN LATERAL (
        SELECT SUM(pr."quantity") as total_ret
        FROM "purchase_returns" pr
        WHERE pr."product_id" = p."id"
          AND pr."return_date" >= ${dateFrom}
          AND pr."return_date" <= ${dateTo}
      ) pret ON true
      LEFT JOIN LATERAL (
        SELECT SUM(sd."quantity") as total_out
        FROM "sale_details" sd
        JOIN "sale_headers" sh ON sh."id" = sd."sale_header_id"
        WHERE sd."product_id" = p."id"
          AND sh."sale_date" >= ${dateFrom}
          AND sh."sale_date" <= ${dateTo}
      ) sout ON true
      WHERE p."is_active" = true
        AND p."is_service" = false
        ${stockFilter}
        ${suppFilter}
        ${catFilter}
      ORDER BY p."code"
    `;

    return rows.map((r) => ({
      ...r,
      currentStock: Number(r.currentStock),
      minStock: Number(r.minStock),
      maxStock: Number(r.maxStock),
      purchasePrice: Number(r.purchasePrice),
      movementIn: Number(r.movementIn),
      movementOut: Number(r.movementOut),
      orderQty: Number(r.orderQty),
    }));
  }

  async getMovement(dto: ReorderMovementDto) {
    const dateFrom = new Date(dto.dateFrom);
    const dateTo = new Date(dto.dateTo);

    const suppFilter = dto.supplierId
      ? Prisma.sql`AND p."default_supplier_id" = ${dto.supplierId}::uuid`
      : Prisma.empty;
    const catFilter = dto.categoryId
      ? Prisma.sql`AND p."category_id" = ${dto.categoryId}`
      : Prisma.empty;
    const stockFilter = !dto.showAll
      ? Prisma.sql`AND p."min_stock" > 0 AND p."stock_actual" <= p."min_stock"`
      : Prisma.empty;

    const rows = await this.prisma.$queryRaw<any[]>`
      SELECT
        p."id" as "productId",
        p."code" as "productCode",
        p."name" as "productName",
        COALESCE(pin.total_in, 0) - COALESCE(pret.total_ret, 0) as "movementIn",
        COALESCE(sout.total_out, 0) as "movementOut",
        p."stock_actual" as "currentStock",
        p."unit"
      FROM "products" p
      LEFT JOIN LATERAL (
        SELECT SUM(pd."quantity") as total_in
        FROM "purchase_details" pd
        JOIN "purchase_headers" ph ON ph."id" = pd."purchase_header_id"
        WHERE pd."product_id" = p."id"
          AND ph."purchase_date" >= ${dateFrom}
          AND ph."purchase_date" <= ${dateTo}
      ) pin ON true
      LEFT JOIN LATERAL (
        SELECT SUM(pr."quantity") as total_ret
        FROM "purchase_returns" pr
        WHERE pr."product_id" = p."id"
          AND pr."return_date" >= ${dateFrom}
          AND pr."return_date" <= ${dateTo}
      ) pret ON true
      LEFT JOIN LATERAL (
        SELECT SUM(sd."quantity") as total_out
        FROM "sale_details" sd
        JOIN "sale_headers" sh ON sh."id" = sd."sale_header_id"
        WHERE sd."product_id" = p."id"
          AND sh."sale_date" >= ${dateFrom}
          AND sh."sale_date" <= ${dateTo}
      ) sout ON true
      WHERE p."is_active" = true
        AND p."is_service" = false
        ${stockFilter}
        ${suppFilter}
        ${catFilter}
      ORDER BY p."code"
    `;

    return rows.map((r) => ({
      ...r,
      movementIn: Number(r.movementIn),
      movementOut: Number(r.movementOut),
      currentStock: Number(r.currentStock),
    }));
  }

  async saveReorder(dto: SaveReorderDto) {
    const itemsToSave = dto.items.filter((i) => i.orderQty > 0);

    if (itemsToSave.length === 0) {
      return { message: 'Tidak ada item untuk disimpan', count: 0 };
    }

    // Validate maxStock constraints
    const productIds = itemsToSave.map((i) => i.productId);
    const products = await this.prisma.product.findMany({
      where: { id: { in: productIds } },
      select: { id: true, code: true, maxStock: true },
    });

    const productMap = new Map(products.map((p) => [p.id, p]));
    for (const item of itemsToSave) {
      const product = productMap.get(item.productId);
      if (!product) {
        throw new BadRequestException(
          `Produk dengan ID ${item.productId} tidak ditemukan`,
        );
      }
      if (Number(product.maxStock) > 0 && item.orderQty > Number(product.maxStock)) {
        throw new BadRequestException(
          `Jumlah pesanan (${item.orderQty}) melebihi stok maksimum (${product.maxStock}) untuk produk ${product.code}`,
        );
      }
    }

    const today = new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00.000Z');

    await this.prisma.$transaction(async (tx) => {
      for (const item of itemsToSave) {
        await tx.product.update({
          where: { id: item.productId },
          data: {
            orderQty: item.orderQty,
            purchasePrice: item.purchasePrice,
            orderDate: today,
          },
        });
      }
    });

    return {
      message: `Pesanan berhasil disimpan untuk ${itemsToSave.length} produk`,
      count: itemsToSave.length,
    };
  }

  async getHistory(dto: ReorderHistoryDto) {
    const dateFrom = new Date(dto.dateFrom);
    const dateTo = new Date(dto.dateTo);

    const rows = await this.prisma.$queryRaw<any[]>`
      SELECT
        p."order_date" as "orderDate",
        p."code" as "productCode",
        p."name" as "productName",
        p."order_qty" as "orderQty",
        p."unit"
      FROM "products" p
      WHERE p."order_qty" > 1
        AND p."order_date" >= ${dateFrom}
        AND p."order_date" <= ${dateTo}
      ORDER BY p."order_date", p."code"
    `;

    return rows.map((r) => ({
      ...r,
      orderQty: Number(r.orderQty),
    }));
  }
}
