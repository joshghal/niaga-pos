import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import Decimal from 'decimal.js';
import { PrismaService } from '../../prisma/prisma.service';
import { ReportFilterDto } from './dto/report-filter.dto';

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  // ====================================================================
  // Helper: build date range filter
  // ====================================================================
  private dateRange(field: string, dto: ReportFilterDto): Prisma.Sql {
    const parts: Prisma.Sql[] = [];
    if (dto.dateFrom) {
      parts.push(Prisma.sql`${Prisma.raw(field)} >= ${new Date(dto.dateFrom)}::date`);
    }
    if (dto.dateTo) {
      parts.push(Prisma.sql`${Prisma.raw(field)} >= ${new Date(dto.dateFrom!)}::date`);
    }
    if (parts.length === 0) return Prisma.empty;
    // Use AND for all parts
    return Prisma.sql`AND ${Prisma.join(parts, ' AND ')}`;
  }

  // ====================================================================
  // Helper: strip profit columns for non-admin
  // ====================================================================
  private stripProfitColumns(rows: any[], isAdmin: boolean, profitKeys: string[]): any[] {
    if (isAdmin) return rows;
    return rows.map((row) => {
      const stripped = { ...row };
      for (const key of profitKeys) {
        delete stripped[key];
      }
      return stripped;
    });
  }

  // ====================================================================
  // 1. GET /api/reports/sales/by-customer
  // VB6: RsAdo1 — sales grouped by customer
  // ====================================================================
  async salesByCustomer(dto: ReportFilterDto, isAdmin: boolean) {
    const where: Prisma.SaleHeaderWhereInput = {};
    if (dto.dateFrom || dto.dateTo) {
      where.saleDate = {};
      if (dto.dateFrom) where.saleDate.gte = new Date(dto.dateFrom);
      if (dto.dateTo) where.saleDate.lte = new Date(dto.dateTo);
    }
    if (dto.customerId) where.customerId = dto.customerId;

    const results = await this.prisma.saleHeader.groupBy({
      by: ['customerId'],
      where,
      _count: { id: true },
      _sum: { total: true },
    });

    // Fetch customer names
    const customerIds = results.map((r) => r.customerId).filter(Boolean) as string[];
    const customers = await this.prisma.customer.findMany({
      where: { id: { in: customerIds } },
      select: { id: true, code: true, name: true },
    });
    const customerMap = new Map(customers.map((c) => [c.id, c]));

    // Calculate profit from sale details
    let profitMap = new Map<string, number>();
    if (isAdmin && customerIds.length > 0) {
      const profitData = await this.prisma.$queryRaw<
        { customer_id: string; profit: string }[]
      >`
        SELECT sh.customer_id,
               SUM((sd.sell_price * sd.quantity * (1 - sd.discount_pct / 100)) - (sd.cost_price * sd.quantity)) as profit
        FROM sale_details sd
        JOIN sale_headers sh ON sh.id = sd.sale_header_id
        WHERE sh.customer_id = ANY(${customerIds}::uuid[])
          ${dto.dateFrom ? Prisma.sql`AND sh.sale_date >= ${new Date(dto.dateFrom)}::date` : Prisma.empty}
          ${dto.dateTo ? Prisma.sql`AND sh.sale_date <= ${new Date(dto.dateTo)}::date` : Prisma.empty}
        GROUP BY sh.customer_id
      `;
      profitMap = new Map(profitData.map((p) => [p.customer_id, Number(p.profit)]));
    }

    const rows = results.map((r) => {
      const cust = customerMap.get(r.customerId ?? '');
      const row: any = {
        customerId: r.customerId,
        customerCode: cust?.code ?? 'UMUM',
        customerName: cust?.name ?? 'UMUM',
        totalInvoices: r._count.id,
        totalSales: Number(r._sum.total ?? 0),
      };
      if (isAdmin) {
        row.totalProfit = profitMap.get(r.customerId ?? '') ?? 0;
      }
      return row;
    });

    return { data: rows };
  }

  // ====================================================================
  // 2. GET /api/reports/sales/by-product
  // VB6: RsAdo2 — sales grouped by product
  // ====================================================================
  async salesByProduct(dto: ReportFilterDto, isAdmin: boolean) {
    const dateFilter = this.buildSaleDetailDateFilter(dto);

    const results = await this.prisma.$queryRaw<any[]>`
      SELECT sd.product_id,
             p.code as product_code,
             p.name as product_name,
             p.unit,
             SUM(sd.quantity) as total_qty,
             SUM(sd.sell_price * sd.quantity * (1 - sd.discount_pct / 100)) as total_sales,
             SUM((sd.sell_price * sd.quantity * (1 - sd.discount_pct / 100)) - (sd.cost_price * sd.quantity)) as total_profit
      FROM sale_details sd
      JOIN products p ON p.id = sd.product_id
      JOIN sale_headers sh ON sh.id = sd.sale_header_id
      WHERE 1=1
        ${dto.dateFrom ? Prisma.sql`AND sh.sale_date >= ${new Date(dto.dateFrom)}::date` : Prisma.empty}
        ${dto.dateTo ? Prisma.sql`AND sh.sale_date <= ${new Date(dto.dateTo)}::date` : Prisma.empty}
        ${dto.productId ? Prisma.sql`AND sd.product_id = ${dto.productId}::uuid` : Prisma.empty}
        ${dto.categoryId ? Prisma.sql`AND p.category_id = ${dto.categoryId}` : Prisma.empty}
      GROUP BY sd.product_id, p.code, p.name, p.unit
      ORDER BY total_sales DESC
    `;

    const rows = results.map((r) => {
      const row: any = {
        productId: r.product_id,
        productCode: r.product_code,
        productName: r.product_name,
        unit: r.unit,
        totalQty: Number(r.total_qty),
        totalSales: Number(r.total_sales),
      };
      if (isAdmin) {
        row.totalProfit = Number(r.total_profit);
      }
      return row;
    });

    return { data: rows };
  }

  // ====================================================================
  // 3. GET /api/reports/sales/by-operator
  // VB6: RsAdo3 — sales grouped by operator with payment type breakdown
  // ====================================================================
  async salesByOperator(dto: ReportFilterDto, isAdmin: boolean) {
    const results = await this.prisma.$queryRaw<any[]>`
      SELECT sh.operator,
             COUNT(*)::int as total_invoices,
             SUM(sh.total) as total_sales,
             SUM(CASE WHEN sh.payment_type = 'tunai' THEN sh.total ELSE 0 END) as tunai,
             SUM(CASE WHEN sh.payment_type = 'kredit' THEN sh.total ELSE 0 END) as kredit,
             SUM(CASE WHEN sh.payment_type = 'credit_card' THEN sh.total ELSE 0 END) as credit_card,
             SUM(CASE WHEN sh.payment_type = 'debit_card' THEN sh.total ELSE 0 END) as debit_card,
             SUM(CASE WHEN sh.payment_type = 'transfer' THEN sh.total ELSE 0 END) as transfer
      FROM sale_headers sh
      WHERE 1=1
        ${dto.dateFrom ? Prisma.sql`AND sh.sale_date >= ${new Date(dto.dateFrom)}::date` : Prisma.empty}
        ${dto.dateTo ? Prisma.sql`AND sh.sale_date <= ${new Date(dto.dateTo)}::date` : Prisma.empty}
        ${dto.operator ? Prisma.sql`AND sh.operator = ${dto.operator}` : Prisma.empty}
      GROUP BY sh.operator
      ORDER BY total_sales DESC
    `;

    return {
      data: results.map((r) => ({
        operator: r.operator,
        totalInvoices: Number(r.total_invoices),
        totalSales: Number(r.total_sales),
        tunai: Number(r.tunai),
        kredit: Number(r.kredit),
        creditCard: Number(r.credit_card),
        debitCard: Number(r.debit_card),
        transfer: Number(r.transfer),
      })),
    };
  }

  // ====================================================================
  // 4. GET /api/reports/sales/by-salesman
  // VB6: RsAdo6 — sales grouped by salesman
  // ====================================================================
  async salesBySalesman(dto: ReportFilterDto, isAdmin: boolean) {
    const results = await this.prisma.$queryRaw<any[]>`
      SELECT sh.salesman_id,
             s.code as salesman_code,
             s.name as salesman_name,
             COUNT(*)::int as total_invoices,
             SUM(sh.total) as total_sales,
             SUM(sh.commission) as total_commission
      FROM sale_headers sh
      LEFT JOIN salesman s ON s.id = sh.salesman_id
      WHERE 1=1
        ${dto.dateFrom ? Prisma.sql`AND sh.sale_date >= ${new Date(dto.dateFrom)}::date` : Prisma.empty}
        ${dto.dateTo ? Prisma.sql`AND sh.sale_date <= ${new Date(dto.dateTo)}::date` : Prisma.empty}
        ${dto.salesmanId ? Prisma.sql`AND sh.salesman_id = ${dto.salesmanId}::uuid` : Prisma.empty}
      GROUP BY sh.salesman_id, s.code, s.name
      ORDER BY total_sales DESC
    `;

    // Calculate profit if admin
    let profitBySalesman = new Map<string, number>();
    if (isAdmin) {
      const profitData = await this.prisma.$queryRaw<any[]>`
        SELECT sh.salesman_id,
               SUM((sd.sell_price * sd.quantity * (1 - sd.discount_pct / 100)) - (sd.cost_price * sd.quantity)) as profit
        FROM sale_details sd
        JOIN sale_headers sh ON sh.id = sd.sale_header_id
        WHERE 1=1
          ${dto.dateFrom ? Prisma.sql`AND sh.sale_date >= ${new Date(dto.dateFrom)}::date` : Prisma.empty}
          ${dto.dateTo ? Prisma.sql`AND sh.sale_date <= ${new Date(dto.dateTo)}::date` : Prisma.empty}
          ${dto.salesmanId ? Prisma.sql`AND sh.salesman_id = ${dto.salesmanId}::uuid` : Prisma.empty}
        GROUP BY sh.salesman_id
      `;
      profitBySalesman = new Map(profitData.map((p) => [p.salesman_id, Number(p.profit)]));
    }

    return {
      data: results.map((r) => {
        const row: any = {
          salesmanId: r.salesman_id,
          salesmanCode: r.salesman_code,
          salesmanName: r.salesman_name,
          totalInvoices: Number(r.total_invoices),
          totalSales: Number(r.total_sales),
          totalCommission: Number(r.total_commission),
        };
        if (isAdmin) {
          row.totalProfit = profitBySalesman.get(r.salesman_id) ?? 0;
        }
        return row;
      }),
    };
  }

  // ====================================================================
  // 4b. GET /api/reports/sales/by-salesman?detail=true
  // Phase 13 Fix 13: Product-level detail by salesman
  // ====================================================================
  async salesBySalesmanDetailed(dto: ReportFilterDto, isAdmin: boolean) {
    const results = await this.prisma.$queryRaw<any[]>`
      SELECT sh.salesman_id, s.code as salesman_code, s.name as salesman_name,
             sd.product_id, p.code as product_code, p.name as product_name,
             SUM(sd.quantity) as total_qty,
             SUM(sd.sell_price * sd.quantity * (1 - sd.discount_pct / 100)) as total_sales,
             SUM((sd.sell_price * sd.quantity * (1 - sd.discount_pct / 100)) - (sd.cost_price * sd.quantity)) as total_profit
      FROM sale_details sd
      JOIN sale_headers sh ON sh.id = sd.sale_header_id
      LEFT JOIN salesman s ON s.id = sh.salesman_id
      JOIN products p ON p.id = sd.product_id
      WHERE 1=1
        ${dto.dateFrom ? Prisma.sql`AND sh.sale_date >= ${new Date(dto.dateFrom)}::date` : Prisma.empty}
        ${dto.dateTo ? Prisma.sql`AND sh.sale_date <= ${new Date(dto.dateTo)}::date` : Prisma.empty}
        ${dto.salesmanId ? Prisma.sql`AND sh.salesman_id = ${dto.salesmanId}::uuid` : Prisma.empty}
      GROUP BY sh.salesman_id, s.code, s.name, sd.product_id, p.code, p.name
      ORDER BY s.name ASC, total_sales DESC
    `;

    return {
      data: results.map((r) => {
        const row: any = {
          salesmanId: r.salesman_id,
          salesmanCode: r.salesman_code,
          salesmanName: r.salesman_name,
          productId: r.product_id,
          productCode: r.product_code,
          productName: r.product_name,
          totalQty: Number(r.total_qty),
          totalSales: Number(r.total_sales),
        };
        if (isAdmin) row.totalProfit = Number(r.total_profit);
        return row;
      }),
    };
  }

  // ====================================================================
  // 5. GET /api/reports/sales/by-category
  // VB6: RsAdo4 + RsAdo9 — sales by product category or customer category
  // ====================================================================
  async salesByCategory(dto: ReportFilterDto, isAdmin: boolean) {
    const groupByCustomerCategory = dto.groupBy === 'customer_category';

    if (groupByCustomerCategory) {
      const results = await this.prisma.$queryRaw<any[]>`
        SELECT COALESCE(c.category, 'Tanpa Kategori') as category_name,
               COUNT(DISTINCT sh.id)::int as total_invoices,
               SUM(sh.total) as total_sales
        FROM sale_headers sh
        LEFT JOIN customers c ON c.id = sh.customer_id
        WHERE 1=1
          ${dto.dateFrom ? Prisma.sql`AND sh.sale_date >= ${new Date(dto.dateFrom)}::date` : Prisma.empty}
          ${dto.dateTo ? Prisma.sql`AND sh.sale_date <= ${new Date(dto.dateTo)}::date` : Prisma.empty}
        GROUP BY COALESCE(c.category, 'Tanpa Kategori')
        ORDER BY total_sales DESC
      `;
      return {
        data: results.map((r) => ({
          categoryName: r.category_name,
          totalInvoices: Number(r.total_invoices),
          totalSales: Number(r.total_sales),
        })),
      };
    }

    // Default: group by product category
    const results = await this.prisma.$queryRaw<any[]>`
      SELECT cat.id as category_id,
             COALESCE(cat.name, 'Tanpa Kategori') as category_name,
             SUM(sd.quantity) as total_qty,
             SUM(sd.sell_price * sd.quantity * (1 - sd.discount_pct / 100)) as total_sales,
             SUM((sd.sell_price * sd.quantity * (1 - sd.discount_pct / 100)) - (sd.cost_price * sd.quantity)) as total_profit
      FROM sale_details sd
      JOIN products p ON p.id = sd.product_id
      JOIN sale_headers sh ON sh.id = sd.sale_header_id
      LEFT JOIN categories cat ON cat.id = p.category_id
      WHERE 1=1
        ${dto.dateFrom ? Prisma.sql`AND sh.sale_date >= ${new Date(dto.dateFrom)}::date` : Prisma.empty}
        ${dto.dateTo ? Prisma.sql`AND sh.sale_date <= ${new Date(dto.dateTo)}::date` : Prisma.empty}
        ${dto.categoryId ? Prisma.sql`AND p.category_id = ${dto.categoryId}` : Prisma.empty}
      GROUP BY cat.id, cat.name
      ORDER BY total_sales DESC
    `;

    return {
      data: results.map((r) => {
        const row: any = {
          categoryId: r.category_id,
          categoryName: r.category_name,
          totalQty: Number(r.total_qty),
          totalSales: Number(r.total_sales),
        };
        if (isAdmin) {
          row.totalProfit = Number(r.total_profit);
        }
        return row;
      }),
    };
  }

  // ====================================================================
  // 6. GET /api/reports/sales/daily-summary
  // VB6: RsAdo7 — daily aggregation
  // ====================================================================
  async salesDailySummary(dto: ReportFilterDto, isAdmin: boolean) {
    const salesData = await this.prisma.$queryRaw<any[]>`
      SELECT sh.sale_date,
             COUNT(*)::int as total_invoices,
             SUM(sh.total) as total_sales,
             SUM(CASE WHEN sh.payment_type = 'tunai' THEN sh.total ELSE 0 END) as cash_sales,
             SUM(CASE WHEN sh.payment_type = 'kredit' THEN sh.total ELSE 0 END) as kredit_sales,
             SUM(CASE WHEN sh.payment_type IN ('credit_card', 'debit_card') THEN sh.total ELSE 0 END) as card_sales,
             SUM(CASE WHEN sh.payment_type = 'transfer' THEN sh.total ELSE 0 END) as transfer_sales
      FROM sale_headers sh
      WHERE 1=1
        ${dto.dateFrom ? Prisma.sql`AND sh.sale_date >= ${new Date(dto.dateFrom)}::date` : Prisma.empty}
        ${dto.dateTo ? Prisma.sql`AND sh.sale_date <= ${new Date(dto.dateTo)}::date` : Prisma.empty}
      GROUP BY sh.sale_date
      ORDER BY sh.sale_date ASC
    `;

    // Expenses by date
    const expenseData = await this.prisma.$queryRaw<any[]>`
      SELECT expense_date, SUM(amount) as total_expenses
      FROM operational_expenses
      WHERE 1=1
        ${dto.dateFrom ? Prisma.sql`AND expense_date >= ${new Date(dto.dateFrom)}::date` : Prisma.empty}
        ${dto.dateTo ? Prisma.sql`AND expense_date <= ${new Date(dto.dateTo)}::date` : Prisma.empty}
      GROUP BY expense_date
    `;
    const expenseMap = new Map(
      expenseData.map((e) => [
        new Date(e.expense_date).toISOString().slice(0, 10),
        Number(e.total_expenses),
      ]),
    );

    // Profit by date (admin only)
    let profitByDate = new Map<string, number>();
    if (isAdmin) {
      const profitData = await this.prisma.$queryRaw<any[]>`
        SELECT sh.sale_date,
               SUM((sd.sell_price * sd.quantity * (1 - sd.discount_pct / 100)) - (sd.cost_price * sd.quantity)) as gross_profit
        FROM sale_details sd
        JOIN sale_headers sh ON sh.id = sd.sale_header_id
        WHERE 1=1
          ${dto.dateFrom ? Prisma.sql`AND sh.sale_date >= ${new Date(dto.dateFrom)}::date` : Prisma.empty}
          ${dto.dateTo ? Prisma.sql`AND sh.sale_date <= ${new Date(dto.dateTo)}::date` : Prisma.empty}
        GROUP BY sh.sale_date
      `;
      profitByDate = new Map(
        profitData.map((p) => [
          new Date(p.sale_date).toISOString().slice(0, 10),
          Number(p.gross_profit),
        ]),
      );
    }

    return {
      data: salesData.map((r) => {
        const dateKey = new Date(r.sale_date).toISOString().slice(0, 10);
        const expenses = expenseMap.get(dateKey) ?? 0;
        const row: any = {
          date: dateKey,
          totalInvoices: Number(r.total_invoices),
          totalSales: Number(r.total_sales),
          cashSales: Number(r.cash_sales),
          kreditSales: Number(r.kredit_sales),
          cardSales: Number(r.card_sales),
          transferSales: Number(r.transfer_sales),
          expenses,
        };
        if (isAdmin) {
          const grossProfit = profitByDate.get(dateKey) ?? 0;
          row.grossProfit = grossProfit;
          row.netProfit = grossProfit - expenses;
        }
        return row;
      }),
    };
  }

  // ====================================================================
  // 7. GET /api/reports/sales/detailed
  // VB6: RsAdo11 — transaction-level detail
  // ====================================================================
  async salesDetailed(dto: ReportFilterDto, isAdmin: boolean) {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 50;
    const offset = (page - 1) * limit;

    const where: Prisma.SaleDetailWhereInput = {
      saleHeader: {
        ...(dto.dateFrom || dto.dateTo
          ? {
              saleDate: {
                ...(dto.dateFrom ? { gte: new Date(dto.dateFrom) } : {}),
                ...(dto.dateTo ? { lte: new Date(dto.dateTo) } : {}),
              },
            }
          : {}),
        ...(dto.customerId ? { customerId: dto.customerId } : {}),
      },
      ...(dto.productId ? { productId: dto.productId } : {}),
    };

    const [data, total] = await Promise.all([
      this.prisma.saleDetail.findMany({
        where,
        skip: offset,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          product: { select: { id: true, code: true, name: true, unit: true } },
          saleHeader: {
            select: {
              invoiceNumber: true,
              saleDate: true,
              operator: true,
              customer: { select: { id: true, code: true, name: true } },
            },
          },
        },
      }),
      this.prisma.saleDetail.count({ where }),
    ]);

    const rows = data.map((d) => {
      const row: any = {
        invoiceNumber: d.saleHeader.invoiceNumber,
        saleDate: d.saleHeader.saleDate,
        operator: d.saleHeader.operator,
        customerCode: d.saleHeader.customer?.code ?? null,
        customerName: d.saleHeader.customer?.name ?? null,
        productCode: d.product.code,
        productName: d.product.name,
        unit: d.product.unit,
        quantity: Number(d.quantity),
        sellPrice: Number(d.sellPrice),
        discountPct: Number(d.discountPct),
        lineTotal: new Decimal(d.sellPrice)
          .mul(new Decimal(d.quantity))
          .mul(new Decimal(1).minus(new Decimal(d.discountPct).div(100)))
          .toDecimalPlaces(2)
          .toNumber(),
      };
      if (isAdmin) {
        row.costPrice = Number(d.costPrice);
        row.profit = new Decimal(d.sellPrice)
          .mul(new Decimal(d.quantity))
          .mul(new Decimal(1).minus(new Decimal(d.discountPct).div(100)))
          .minus(new Decimal(d.costPrice).mul(new Decimal(d.quantity)))
          .toDecimalPlaces(2)
          .toNumber();
      }
      return row;
    });

    return {
      data: rows,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  // ====================================================================
  // 8. GET /api/reports/purchases/by-supplier
  // VB6: RsLapBeli1 — purchases grouped by supplier
  // ====================================================================
  async purchasesBySupplier(dto: ReportFilterDto) {
    const results = await this.prisma.$queryRaw<any[]>`
      SELECT ph.supplier_id,
             s.code as supplier_code,
             s.name as supplier_name,
             COUNT(*)::int as total_invoices,
             SUM(ph.total) as total_purchases
      FROM purchase_headers ph
      JOIN suppliers s ON s.id = ph.supplier_id
      WHERE ph.purchase_type != 'konversi'
        ${dto.dateFrom ? Prisma.sql`AND ph.purchase_date >= ${new Date(dto.dateFrom)}::date` : Prisma.empty}
        ${dto.dateTo ? Prisma.sql`AND ph.purchase_date <= ${new Date(dto.dateTo)}::date` : Prisma.empty}
        ${dto.supplierId ? Prisma.sql`AND ph.supplier_id = ${dto.supplierId}::uuid` : Prisma.empty}
      GROUP BY ph.supplier_id, s.code, s.name
      ORDER BY total_purchases DESC
    `;

    return {
      data: results.map((r) => ({
        supplierId: r.supplier_id,
        supplierCode: r.supplier_code,
        supplierName: r.supplier_name,
        totalInvoices: Number(r.total_invoices),
        totalPurchases: Number(r.total_purchases),
      })),
    };
  }

  // ====================================================================
  // 9. GET /api/reports/purchases/by-product
  // VB6: RsLapBeli2 — purchases grouped by product
  // ====================================================================
  async purchasesByProduct(dto: ReportFilterDto) {
    const results = await this.prisma.$queryRaw<any[]>`
      SELECT pd.product_id,
             p.code as product_code,
             p.name as product_name,
             p.unit,
             SUM(pd.quantity) as total_qty,
             SUM(pd.purchase_price * pd.quantity) as total_cost
      FROM purchase_details pd
      JOIN products p ON p.id = pd.product_id
      JOIN purchase_headers ph ON ph.id = pd.purchase_header_id
      WHERE ph.invoice_number NOT LIKE 'NK-%'
        ${dto.dateFrom ? Prisma.sql`AND ph.purchase_date >= ${new Date(dto.dateFrom)}::date` : Prisma.empty}
        ${dto.dateTo ? Prisma.sql`AND ph.purchase_date <= ${new Date(dto.dateTo)}::date` : Prisma.empty}
        ${dto.productId ? Prisma.sql`AND pd.product_id = ${dto.productId}::uuid` : Prisma.empty}
        ${dto.categoryId ? Prisma.sql`AND p.category_id = ${dto.categoryId}` : Prisma.empty}
      GROUP BY pd.product_id, p.code, p.name, p.unit
      ORDER BY total_cost DESC
    `;

    return {
      data: results.map((r) => ({
        productId: r.product_id,
        productCode: r.product_code,
        productName: r.product_name,
        unit: r.unit,
        totalQty: Number(r.total_qty),
        totalCost: Number(r.total_cost),
      })),
    };
  }

  // ====================================================================
  // 10. GET /api/reports/purchases/detailed
  // VB6: RsLapBeli3 + RsLapBeli4 — transaction-level purchases
  // ====================================================================
  async purchasesDetailed(dto: ReportFilterDto) {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 50;
    const offset = (page - 1) * limit;

    const where: Prisma.PurchaseDetailWhereInput = {
      purchaseHeader: {
        ...(dto.dateFrom || dto.dateTo
          ? {
              purchaseDate: {
                ...(dto.dateFrom ? { gte: new Date(dto.dateFrom) } : {}),
                ...(dto.dateTo ? { lte: new Date(dto.dateTo) } : {}),
              },
            }
          : {}),
        ...(dto.supplierId ? { supplierId: dto.supplierId } : {}),
      },
      ...(dto.productId ? { productId: dto.productId } : {}),
    };

    const [data, total] = await Promise.all([
      this.prisma.purchaseDetail.findMany({
        where,
        skip: offset,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          product: { select: { id: true, code: true, name: true, unit: true } },
          purchaseHeader: {
            select: {
              invoiceNumber: true,
              purchaseDate: true,
              operator: true,
              taxInvoiceNo: true,
              supplier: { select: { id: true, code: true, name: true } },
            },
          },
        },
      }),
      this.prisma.purchaseDetail.count({ where }),
    ]);

    return {
      data: data.map((d) => ({
        invoiceNumber: d.purchaseHeader?.invoiceNumber,
        purchaseDate: d.purchaseHeader?.purchaseDate,
        supplierCode: d.purchaseHeader?.supplier?.code,
        supplierName: d.purchaseHeader?.supplier?.name,
        taxInvoiceNo: d.purchaseHeader?.taxInvoiceNo,
        productCode: d.product.code,
        productName: d.product.name,
        unit: d.product.unit,
        quantity: Number(d.quantity),
        remaining: Number(d.remaining),
        purchasePrice: Number(d.purchasePrice),
        discount1: Number(d.discount1),
        discount2: Number(d.discount2),
        discount3: Number(d.discount3),
        discount4: Number(d.discount4),
        taxPct: Number(d.taxPct),
      })),
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  // ====================================================================
  // 11. GET /api/reports/returns/sales
  // VB6: RsReturJual — sale returns by customer/product/operator
  // ====================================================================
  async returnsSales(dto: ReportFilterDto, isAdmin: boolean) {
    const groupBy = dto.groupBy ?? 'customer';

    if (groupBy === 'product') {
      const results = await this.prisma.$queryRaw<any[]>`
        SELECT sr.product_id,
               p.code as product_code,
               p.name as product_name,
               SUM(sr.quantity) as total_qty,
               SUM(sr.return_value) as total_value,
               SUM(sr.cost_price * sr.quantity) as cost_value
        FROM sale_returns sr
        JOIN products p ON p.id = sr.product_id
        WHERE 1=1
          ${dto.dateFrom ? Prisma.sql`AND sr.return_date >= ${new Date(dto.dateFrom)}::date` : Prisma.empty}
          ${dto.dateTo ? Prisma.sql`AND sr.return_date <= ${new Date(dto.dateTo)}::date` : Prisma.empty}
        GROUP BY sr.product_id, p.code, p.name
        ORDER BY total_value DESC
      `;
      return {
        data: results.map((r) => {
          const row: any = {
            productId: r.product_id,
            productCode: r.product_code,
            productName: r.product_name,
            totalQty: Number(r.total_qty),
            totalValue: Number(r.total_value),
          };
          if (isAdmin) row.costValue = Number(r.cost_value);
          return row;
        }),
      };
    }

    if (groupBy === 'operator') {
      const results = await this.prisma.$queryRaw<any[]>`
        SELECT sr.operator,
               COUNT(*)::int as total_returns,
               SUM(sr.return_value) as total_value
        FROM sale_returns sr
        WHERE 1=1
          ${dto.dateFrom ? Prisma.sql`AND sr.return_date >= ${new Date(dto.dateFrom)}::date` : Prisma.empty}
          ${dto.dateTo ? Prisma.sql`AND sr.return_date <= ${new Date(dto.dateTo)}::date` : Prisma.empty}
        GROUP BY sr.operator
        ORDER BY total_value DESC
      `;
      return {
        data: results.map((r) => ({
          operator: r.operator,
          totalReturns: Number(r.total_returns),
          totalValue: Number(r.total_value),
        })),
      };
    }

    // Default: group by customer
    const results = await this.prisma.$queryRaw<any[]>`
      SELECT sh.customer_id,
             c.code as customer_code,
             c.name as customer_name,
             COUNT(*)::int as total_returns,
             SUM(sr.quantity) as total_qty,
             SUM(sr.return_value) as total_value,
             SUM(sr.cost_price * sr.quantity) as cost_value
      FROM sale_returns sr
      LEFT JOIN sale_headers sh ON sh.id = sr.sale_header_id
      LEFT JOIN customers c ON c.id = sh.customer_id
      WHERE 1=1
        ${dto.dateFrom ? Prisma.sql`AND sr.return_date >= ${new Date(dto.dateFrom)}::date` : Prisma.empty}
        ${dto.dateTo ? Prisma.sql`AND sr.return_date <= ${new Date(dto.dateTo)}::date` : Prisma.empty}
      GROUP BY sh.customer_id, c.code, c.name
      ORDER BY total_value DESC
    `;

    return {
      data: results.map((r) => {
        const row: any = {
          customerId: r.customer_id,
          customerCode: r.customer_code,
          customerName: r.customer_name,
          totalReturns: Number(r.total_returns),
          totalQty: Number(r.total_qty),
          totalValue: Number(r.total_value),
        };
        if (isAdmin) row.costValue = Number(r.cost_value);
        return row;
      }),
    };
  }

  // ====================================================================
  // 12. GET /api/reports/returns/purchases
  // VB6: RsReturBeli — purchase returns by supplier/product
  // ====================================================================
  async returnsPurchases(dto: ReportFilterDto) {
    const groupBy = dto.groupBy ?? 'supplier';

    if (groupBy === 'product') {
      const results = await this.prisma.$queryRaw<any[]>`
        SELECT pr.product_id,
               p.code as product_code,
               p.name as product_name,
               SUM(pr.quantity) as total_qty,
               SUM(pr.return_value) as total_value
        FROM purchase_returns pr
        JOIN products p ON p.id = pr.product_id
        WHERE 1=1
          ${dto.dateFrom ? Prisma.sql`AND pr.return_date >= ${new Date(dto.dateFrom)}::date` : Prisma.empty}
          ${dto.dateTo ? Prisma.sql`AND pr.return_date <= ${new Date(dto.dateTo)}::date` : Prisma.empty}
        GROUP BY pr.product_id, p.code, p.name
        ORDER BY total_value DESC
      `;
      return {
        data: results.map((r) => ({
          productId: r.product_id,
          productCode: r.product_code,
          productName: r.product_name,
          totalQty: Number(r.total_qty),
          totalValue: Number(r.total_value),
        })),
      };
    }

    // Default: group by supplier
    const results = await this.prisma.$queryRaw<any[]>`
      SELECT pr.supplier_id,
             s.code as supplier_code,
             s.name as supplier_name,
             COUNT(*)::int as total_returns,
             SUM(pr.quantity) as total_qty,
             SUM(pr.return_value) as total_value
      FROM purchase_returns pr
      JOIN suppliers s ON s.id = pr.supplier_id
      WHERE 1=1
        ${dto.dateFrom ? Prisma.sql`AND pr.return_date >= ${new Date(dto.dateFrom)}::date` : Prisma.empty}
        ${dto.dateTo ? Prisma.sql`AND pr.return_date <= ${new Date(dto.dateTo)}::date` : Prisma.empty}
        ${dto.supplierId ? Prisma.sql`AND pr.supplier_id = ${dto.supplierId}::uuid` : Prisma.empty}
      GROUP BY pr.supplier_id, s.code, s.name
      ORDER BY total_value DESC
    `;

    return {
      data: results.map((r) => ({
        supplierId: r.supplier_id,
        supplierCode: r.supplier_code,
        supplierName: r.supplier_name,
        totalReturns: Number(r.total_returns),
        totalQty: Number(r.total_qty),
        totalValue: Number(r.total_value),
      })),
    };
  }

  // ====================================================================
  // 13. GET /api/reports/finance/collections
  // VB6: FrmLapPenagihan — overdue AR/AP invoices
  // ====================================================================
  async financeCollections(dto: ReportFilterDto) {
    const overdueAr = await this.prisma.saleHeader.findMany({
      where: {
        settlement: 'belum_lunas',
        paymentType: 'kredit',
        ...(dto.dateTo ? { dueDate: { lte: new Date(dto.dateTo) } } : {}),
        ...(dto.customerId ? { customerId: dto.customerId } : {}),
      },
      select: {
        id: true,
        invoiceNumber: true,
        saleDate: true,
        dueDate: true,
        total: true,
        totalPaid: true,
        customer: { select: { id: true, code: true, name: true, phone: true } },
      },
      orderBy: { dueDate: 'asc' },
    });

    const overdueAp = await this.prisma.purchaseHeader.findMany({
      where: {
        settlement: 'belum_lunas',
        purchaseType: 'kredit',
        ...(dto.dateTo ? { dueDate: { lte: new Date(dto.dateTo) } } : {}),
        ...(dto.supplierId ? { supplierId: dto.supplierId } : {}),
      },
      select: {
        id: true,
        invoiceNumber: true,
        purchaseDate: true,
        dueDate: true,
        total: true,
        supplier: { select: { id: true, code: true, name: true, phone: true } },
      },
      orderBy: { dueDate: 'asc' },
    });

    return {
      receivables: overdueAr.map((ar) => ({
        invoiceNumber: ar.invoiceNumber,
        saleDate: ar.saleDate,
        dueDate: ar.dueDate,
        total: Number(ar.total),
        totalPaid: Number(ar.totalPaid),
        remaining: new Decimal(ar.total).minus(new Decimal(ar.totalPaid)).toNumber(),
        customerCode: ar.customer?.code,
        customerName: ar.customer?.name,
        customerPhone: ar.customer?.phone,
      })),
      payables: overdueAp.map((ap) => ({
        invoiceNumber: ap.invoiceNumber,
        purchaseDate: ap.purchaseDate,
        dueDate: ap.dueDate,
        total: Number(ap.total),
        supplierCode: ap.supplier?.code,
        supplierName: ap.supplier?.name,
        supplierPhone: ap.supplier?.phone,
      })),
    };
  }

  // ====================================================================
  // 14. GET /api/reports/finance/cashier-settlement
  // VB6: FrmLapSetor — daily cashier deposit report
  // ====================================================================
  async financeCashierSettlement(dto: ReportFilterDto) {
    // Sales revenue (kas masuk from sales) by operator per date
    const salesByOperator = await this.prisma.$queryRaw<any[]>`
      SELECT ct.operator,
             ct.transaction_date as date,
             SUM(ct.amount) as total_revenue
      FROM cash_transactions ct
      WHERE ct.direction = 'masuk'
        AND ct.reference_type = 'sale'
        ${dto.dateFrom ? Prisma.sql`AND ct.transaction_date >= ${new Date(dto.dateFrom)}::date` : Prisma.empty}
        ${dto.dateTo ? Prisma.sql`AND ct.transaction_date <= ${new Date(dto.dateTo)}::date` : Prisma.empty}
      GROUP BY ct.operator, ct.transaction_date
      ORDER BY ct.transaction_date ASC, ct.operator ASC
    `;

    // Cashier deposits per operator per date
    const deposits = await this.prisma.$queryRaw<any[]>`
      SELECT COALESCE(cashier_name, operator) as operator,
             deposit_date as date,
             SUM(amount) as total_deposited
      FROM cashier_deposits
      WHERE 1=1
        ${dto.dateFrom ? Prisma.sql`AND deposit_date >= ${new Date(dto.dateFrom)}::date` : Prisma.empty}
        ${dto.dateTo ? Prisma.sql`AND deposit_date <= ${new Date(dto.dateTo)}::date` : Prisma.empty}
      GROUP BY COALESCE(cashier_name, operator), deposit_date
      ORDER BY deposit_date ASC
    `;

    const depositMap = new Map<string, number>();
    for (const d of deposits) {
      const key = `${d.operator}|${new Date(d.date).toISOString().slice(0, 10)}`;
      depositMap.set(key, Number(d.total_deposited));
    }

    return {
      data: salesByOperator.map((r) => {
        const dateKey = new Date(r.date).toISOString().slice(0, 10);
        const key = `${r.operator}|${dateKey}`;
        const deposited = depositMap.get(key) ?? 0;
        const revenue = Number(r.total_revenue);
        return {
          operator: r.operator,
          date: dateKey,
          revenue,
          deposited,
          difference: new Decimal(revenue).minus(deposited).toNumber(),
        };
      }),
    };
  }

  // ====================================================================
  // 15. GET /api/reports/finance/profit-loss
  // VB6: FrmlapRLBulanan — monthly P&L (admin only)
  // ====================================================================
  async financeProfitLoss(dto: ReportFilterDto) {
    const grossProfitData = await this.prisma.$queryRaw<any[]>`
      SELECT DATE_TRUNC('month', sh.sale_date) as month,
             SUM((sd.sell_price * sd.quantity * (1 - sd.discount_pct / 100)) - (sd.cost_price * sd.quantity)) as gross_profit,
             SUM(sd.sell_price * sd.quantity * (1 - sd.discount_pct / 100)) as total_revenue
      FROM sale_details sd
      JOIN sale_headers sh ON sh.id = sd.sale_header_id
      WHERE 1=1
        ${dto.dateFrom ? Prisma.sql`AND sh.sale_date >= ${new Date(dto.dateFrom)}::date` : Prisma.empty}
        ${dto.dateTo ? Prisma.sql`AND sh.sale_date <= ${new Date(dto.dateTo)}::date` : Prisma.empty}
      GROUP BY DATE_TRUNC('month', sh.sale_date)
      ORDER BY month ASC
    `;

    const expenseData = await this.prisma.$queryRaw<any[]>`
      SELECT DATE_TRUNC('month', expense_date) as month,
             SUM(amount) as total_expenses
      FROM operational_expenses
      WHERE 1=1
        ${dto.dateFrom ? Prisma.sql`AND expense_date >= ${new Date(dto.dateFrom)}::date` : Prisma.empty}
        ${dto.dateTo ? Prisma.sql`AND expense_date <= ${new Date(dto.dateTo)}::date` : Prisma.empty}
      GROUP BY DATE_TRUNC('month', expense_date)
    `;

    const expenseMap = new Map(
      expenseData.map((e) => [
        new Date(e.month).toISOString().slice(0, 7),
        Number(e.total_expenses),
      ]),
    );

    return {
      data: grossProfitData.map((r) => {
        const monthKey = new Date(r.month).toISOString().slice(0, 7);
        const expenses = expenseMap.get(monthKey) ?? 0;
        const grossProfit = Number(r.gross_profit);
        return {
          month: monthKey,
          totalRevenue: Number(r.total_revenue),
          grossProfit,
          operationalExpenses: expenses,
          netProfit: grossProfit - expenses,
        };
      }),
    };
  }

  // ====================================================================
  // 16. GET /api/reports/inventory/stock-valuation
  // Current stock × FIFO cost price = inventory value per product
  // ====================================================================
  async inventoryStockValuation(dto: ReportFilterDto) {
    const results = await this.prisma.$queryRaw<any[]>`
      SELECT p.id as product_id,
             p.code as product_code,
             p.name as product_name,
             p.unit,
             p.stock_actual,
             cat.name as category_name,
             COALESCE(
               (SELECT SUM(pd.remaining * pd.purchase_price)
                FROM purchase_details pd
                WHERE pd.product_id = p.id AND pd.remaining > 0), 0
             ) as stock_value
      FROM products p
      LEFT JOIN categories cat ON cat.id = p.category_id
      WHERE p.is_active = true
        ${dto.categoryId ? Prisma.sql`AND p.category_id = ${dto.categoryId}` : Prisma.empty}
        ${dto.productId ? Prisma.sql`AND p.id = ${dto.productId}::uuid` : Prisma.empty}
      ORDER BY p.code ASC
    `;

    const totalValue = results.reduce((sum, r) => sum + Number(r.stock_value), 0);

    return {
      data: results.map((r) => ({
        productId: r.product_id,
        productCode: r.product_code,
        productName: r.product_name,
        unit: r.unit,
        categoryName: r.category_name,
        stockActual: Number(r.stock_actual),
        stockValue: Number(r.stock_value),
      })),
      summary: { totalValue },
    };
  }

  // ====================================================================
  // 17. GET /api/reports/inventory/adjustments
  // VB6: LapPenyesuaian — adjustment history
  // ====================================================================
  async inventoryAdjustments(dto: ReportFilterDto) {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 50;
    const offset = (page - 1) * limit;

    const where: Prisma.StockAdjustmentWhereInput = {
      ...(dto.dateFrom || dto.dateTo
        ? {
            adjustmentDate: {
              ...(dto.dateFrom ? { gte: new Date(dto.dateFrom) } : {}),
              ...(dto.dateTo ? { lte: new Date(dto.dateTo) } : {}),
            },
          }
        : {}),
      ...(dto.productId ? { productId: dto.productId } : {}),
    };

    const [data, total] = await Promise.all([
      this.prisma.stockAdjustment.findMany({
        where,
        skip: offset,
        take: limit,
        orderBy: { adjustmentDate: 'desc' },
        include: {
          product: { select: { id: true, code: true, name: true, unit: true } },
        },
      }),
      this.prisma.stockAdjustment.count({ where }),
    ]);

    return {
      data: data.map((a) => ({
        referenceNo: a.referenceNo,
        adjustmentDate: a.adjustmentDate,
        productCode: a.product.code,
        productName: a.product.name,
        stockBefore: Number(a.stockBefore),
        stockAfter: Number(a.stockAfter),
        difference: Number(a.difference),
        qtyOut: Number(a.qtyOut),
        reason: a.reason,
        operator: a.operator,
      })),
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  // ====================================================================
  // 18. GET /api/reports/ar-aging
  // P1-14: AR Aging Report — receivables bucketed by days outstanding
  // ====================================================================
  async arAging() {
    const results = await this.prisma.$queryRaw<any[]>`
      SELECT sh.id, sh.invoice_number, sh.sale_date, sh.due_date, sh.total, sh.total_paid,
             c.id as customer_id, c.code as customer_code, c.name as customer_name,
             (sh.total - sh.total_paid) as outstanding,
             EXTRACT(DAY FROM NOW() - sh.sale_date) as days_outstanding
      FROM sale_headers sh
      LEFT JOIN customers c ON c.id = sh.customer_id
      WHERE sh.settlement = 'belum_lunas'
      ORDER BY sh.sale_date ASC
    `;

    const buckets = {
      current: [] as any[],
      days30: [] as any[],
      days60: [] as any[],
      days90: [] as any[],
      over90: [] as any[],
    };

    for (const r of results) {
      const item = {
        invoiceNumber: r.invoice_number,
        saleDate: r.sale_date,
        dueDate: r.due_date,
        total: Number(r.total),
        totalPaid: Number(r.total_paid),
        outstanding: Number(r.outstanding),
        daysOutstanding: Number(r.days_outstanding),
        customerCode: r.customer_code,
        customerName: r.customer_name,
      };
      const days = Number(r.days_outstanding);
      if (days <= 30) buckets.current.push(item);
      else if (days <= 60) buckets.days30.push(item);
      else if (days <= 90) buckets.days60.push(item);
      else if (days <= 120) buckets.days90.push(item);
      else buckets.over90.push(item);
    }

    return {
      buckets,
      summary: {
        current: buckets.current.reduce((s, i) => s + i.outstanding, 0),
        days30: buckets.days30.reduce((s, i) => s + i.outstanding, 0),
        days60: buckets.days60.reduce((s, i) => s + i.outstanding, 0),
        days90: buckets.days90.reduce((s, i) => s + i.outstanding, 0),
        over90: buckets.over90.reduce((s, i) => s + i.outstanding, 0),
      },
    };
  }

  // ====================================================================
  // 19. GET /api/reports/ap-aging
  // P1-15: AP Aging Report — payables bucketed by days outstanding
  // ====================================================================
  async apAging() {
    const results = await this.prisma.$queryRaw<any[]>`
      SELECT ph.id, ph.invoice_number, ph.purchase_date, ph.due_date, ph.total, ph.down_payment,
             s.id as supplier_id, s.code as supplier_code, s.name as supplier_name,
             COALESCE((SELECT SUM(pp.amount) FROM payable_payments pp WHERE pp.purchase_header_id = ph.id), 0) as total_paid,
             (ph.total - ph.down_payment - COALESCE((SELECT SUM(pp.amount) FROM payable_payments pp WHERE pp.purchase_header_id = ph.id), 0)) as outstanding,
             EXTRACT(DAY FROM NOW() - ph.purchase_date) as days_outstanding
      FROM purchase_headers ph
      LEFT JOIN suppliers s ON s.id = ph.supplier_id
      WHERE ph.settlement = 'belum_lunas'
      ORDER BY ph.purchase_date ASC
    `;

    const buckets = {
      current: [] as any[],
      days30: [] as any[],
      days60: [] as any[],
      days90: [] as any[],
      over90: [] as any[],
    };

    for (const r of results) {
      const item = {
        invoiceNumber: r.invoice_number,
        purchaseDate: r.purchase_date,
        dueDate: r.due_date,
        total: Number(r.total),
        downPayment: Number(r.down_payment),
        totalPaid: Number(r.total_paid),
        outstanding: Number(r.outstanding),
        daysOutstanding: Number(r.days_outstanding),
        supplierCode: r.supplier_code,
        supplierName: r.supplier_name,
      };
      const days = Number(r.days_outstanding);
      if (days <= 30) buckets.current.push(item);
      else if (days <= 60) buckets.days30.push(item);
      else if (days <= 90) buckets.days60.push(item);
      else if (days <= 120) buckets.days90.push(item);
      else buckets.over90.push(item);
    }

    return {
      buckets,
      summary: {
        current: buckets.current.reduce((s, i) => s + i.outstanding, 0),
        days30: buckets.days30.reduce((s, i) => s + i.outstanding, 0),
        days60: buckets.days60.reduce((s, i) => s + i.outstanding, 0),
        days90: buckets.days90.reduce((s, i) => s + i.outstanding, 0),
        over90: buckets.over90.reduce((s, i) => s + i.outstanding, 0),
      },
    };
  }

  // ====================================================================
  // 20. GET /api/reports/stock-card
  // P1-16: Stock Card Report — movement history per product
  // ====================================================================
  async stockCard(productId: string, dateFrom?: string, dateTo?: string) {
    // Purchases (incoming stock)
    const purchases = await this.prisma.$queryRaw<any[]>`
      SELECT pd.purchase_date as date, 'purchase' as type, ph.invoice_number as reference,
             pd.quantity as qty_in, 0 as qty_out, pd.purchase_price as unit_price
      FROM purchase_details pd
      JOIN purchase_headers ph ON ph.id = pd.purchase_header_id
      WHERE pd.product_id = ${productId}::uuid
        ${dateFrom ? Prisma.sql`AND pd.purchase_date >= ${new Date(dateFrom)}::date` : Prisma.empty}
        ${dateTo ? Prisma.sql`AND pd.purchase_date <= ${new Date(dateTo)}::date` : Prisma.empty}
    `;

    // Sales (outgoing stock)
    const sales = await this.prisma.$queryRaw<any[]>`
      SELECT sh.sale_date as date, 'sale' as type, sh.invoice_number as reference,
             0 as qty_in, sd.quantity as qty_out, sd.sell_price as unit_price
      FROM sale_details sd
      JOIN sale_headers sh ON sh.id = sd.sale_header_id
      WHERE sd.product_id = ${productId}::uuid
        ${dateFrom ? Prisma.sql`AND sh.sale_date >= ${new Date(dateFrom)}::date` : Prisma.empty}
        ${dateTo ? Prisma.sql`AND sh.sale_date <= ${new Date(dateTo)}::date` : Prisma.empty}
    `;

    // Merge and sort chronologically
    const movements = [...purchases, ...sales]
      .map((m) => ({
        date: m.date,
        type: m.type,
        reference: m.reference,
        qtyIn: Number(m.qty_in),
        qtyOut: Number(m.qty_out),
        unitPrice: Number(m.unit_price),
      }))
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    // Calculate running balance
    let balance = 0;
    const data = movements.map((m) => {
      balance += m.qtyIn - m.qtyOut;
      return { ...m, balance };
    });

    return { productId, data };
  }

  // ====================================================================
  // Voided Invoices Report (P1-GAP-05)
  // ====================================================================
  async voidedInvoices(from?: string, to?: string) {
    const where: any = {};

    if (from || to) {
      where.cancelledAt = {};
      if (from) where.cancelledAt.gte = new Date(from);
      if (to) {
        const toDate = new Date(to);
        toDate.setHours(23, 59, 59, 999);
        where.cancelledAt.lte = toDate;
      }
    }

    const data = await this.prisma.invoiceCancellation.findMany({
      where,
      include: {
        saleHeader: {
          select: {
            id: true,
            invoiceNumber: true,
            saleDate: true,
            total: true,
            customer: { select: { code: true, name: true } },
          },
        },
      },
      orderBy: { cancelledAt: 'desc' },
    });

    return {
      data: data.map((c) => ({
        id: c.id,
        cancellationNo: c.cancellationNo,
        saleHeaderId: c.saleHeaderId,
        invoiceNumber: c.saleHeader.invoiceNumber,
        saleDate: c.saleHeader.saleDate,
        total: c.saleHeader.total,
        customerCode: c.saleHeader.customer?.code ?? 'UMUM',
        customerName: c.saleHeader.customer?.name ?? 'UMUM',
        reason: c.reason,
        operator: c.operator,
        cancelledAt: c.cancelledAt,
      })),
    };
  }

  // ====================================================================
  // 22. GET /api/reports/tax/pkp
  // PKP Tax Report — sales where supplier of FIFO batch has isPkp=true
  // ====================================================================
  async taxPkp(dto: ReportFilterDto) {
    const results = await this.prisma.$queryRaw<any[]>`
      SELECT sh.invoice_number, sh.sale_date,
             c.code as customer_code, c.name as customer_name,
             p.code as product_code, p.name as product_name,
             sd.quantity as qty, sd.sell_price, sd.cost_price, sd.discount_pct,
             pd.tax_pct,
             (sd.sell_price * sd.quantity * (1 - sd.discount_pct / 100)) as dpp,
             (sd.sell_price * sd.quantity * (1 - sd.discount_pct / 100)) * pd.tax_pct / 100 as ppn,
             (sd.sell_price * sd.quantity * (1 - sd.discount_pct / 100)) * (1 + pd.tax_pct / 100) as total
      FROM sale_details sd
      JOIN sale_headers sh ON sh.id = sd.sale_header_id
      LEFT JOIN customers c ON c.id = sh.customer_id
      JOIN products p ON p.id = sd.product_id
      JOIN purchase_details pd ON pd.id = sd.purchase_detail_id
      JOIN purchase_headers ph ON ph.id = pd.purchase_header_id
      JOIN suppliers s ON s.id = ph.supplier_id
      WHERE s.is_pkp = true
        ${dto.dateFrom ? Prisma.sql`AND sh.sale_date >= ${new Date(dto.dateFrom)}::date` : Prisma.empty}
        ${dto.dateTo ? Prisma.sql`AND sh.sale_date <= ${new Date(dto.dateTo)}::date` : Prisma.empty}
      ORDER BY sh.sale_date ASC, sh.invoice_number ASC
    `;

    return {
      data: results.map((r) => ({
        invoiceNumber: r.invoice_number,
        saleDate: r.sale_date,
        customerCode: r.customer_code,
        customerName: r.customer_name,
        productCode: r.product_code,
        productName: r.product_name,
        qty: Number(r.qty),
        sellPrice: Number(r.sell_price),
        costPrice: Number(r.cost_price),
        dpp: Number(r.dpp),
        ppn: Number(r.ppn),
        total: Number(r.total),
      })),
    };
  }

  // ====================================================================
  // 23. GET /api/reports/sales/customer-product
  // Customer x Product cross report
  // ====================================================================
  async salesCustomerProduct(dto: ReportFilterDto) {
    const results = await this.prisma.$queryRaw<any[]>`
      SELECT sh.customer_id, c.code as customer_code, c.name as customer_name,
             sd.product_id, p.code as product_code, p.name as product_name,
             SUM(sd.quantity) as total_qty,
             SUM(sd.sell_price * sd.quantity * (1 - sd.discount_pct / 100)) as total_sales
      FROM sale_details sd
      JOIN sale_headers sh ON sh.id = sd.sale_header_id
      LEFT JOIN customers c ON c.id = sh.customer_id
      JOIN products p ON p.id = sd.product_id
      WHERE 1=1
        ${dto.dateFrom ? Prisma.sql`AND sh.sale_date >= ${new Date(dto.dateFrom)}::date` : Prisma.empty}
        ${dto.dateTo ? Prisma.sql`AND sh.sale_date <= ${new Date(dto.dateTo)}::date` : Prisma.empty}
      GROUP BY sh.customer_id, c.code, c.name, sd.product_id, p.code, p.name
      ORDER BY c.name ASC, total_sales DESC
    `;

    return {
      data: results.map((r) => ({
        customerId: r.customer_id,
        customerCode: r.customer_code,
        customerName: r.customer_name,
        productId: r.product_id,
        productCode: r.product_code,
        productName: r.product_name,
        totalQty: Number(r.total_qty),
        totalSales: Number(r.total_sales),
      })),
    };
  }

  // ====================================================================
  // 24. GET /api/reports/inventory/transfers
  // Stock transfer report with 3 view modes
  // ====================================================================
  async inventoryTransfers(dto: ReportFilterDto) {
    const view = dto.view ?? 'summary';

    if (view === 'detail') {
      const results = await this.prisma.$queryRaw<any[]>`
        SELECT th.id as transfer_id, th.transfer_number, th.transfer_date, th.destination, th.status,
               td.id as detail_id, p.code as product_code, p.name as product_name, p.unit,
               td.quantity, td.purchase_price, td.sell_price
        FROM transfer_details td
        JOIN transfer_headers th ON th.id = td.transfer_header_id
        JOIN products p ON p.id = td.product_id
        WHERE 1=1
          ${dto.dateFrom ? Prisma.sql`AND th.transfer_date >= ${new Date(dto.dateFrom)}::date` : Prisma.empty}
          ${dto.dateTo ? Prisma.sql`AND th.transfer_date <= ${new Date(dto.dateTo)}::date` : Prisma.empty}
        ORDER BY th.transfer_date ASC, th.transfer_number ASC
      `;

      return {
        data: results.map((r) => ({
          transferId: r.transfer_id,
          transferNumber: r.transfer_number,
          transferDate: r.transfer_date,
          destination: r.destination,
          status: r.status,
          productCode: r.product_code,
          productName: r.product_name,
          unit: r.unit,
          quantity: Number(r.quantity),
          purchasePrice: Number(r.purchase_price),
          sellPrice: Number(r.sell_price),
        })),
      };
    }

    if (view === 'by-product') {
      const results = await this.prisma.$queryRaw<any[]>`
        SELECT td.product_id, p.code as product_code, p.name as product_name, p.unit,
               SUM(td.quantity) as total_qty,
               SUM(td.quantity * td.purchase_price) as total_value
        FROM transfer_details td
        JOIN transfer_headers th ON th.id = td.transfer_header_id
        JOIN products p ON p.id = td.product_id
        WHERE 1=1
          ${dto.dateFrom ? Prisma.sql`AND th.transfer_date >= ${new Date(dto.dateFrom)}::date` : Prisma.empty}
          ${dto.dateTo ? Prisma.sql`AND th.transfer_date <= ${new Date(dto.dateTo)}::date` : Prisma.empty}
        GROUP BY td.product_id, p.code, p.name, p.unit
        ORDER BY total_value DESC
      `;

      return {
        data: results.map((r) => ({
          productId: r.product_id,
          productCode: r.product_code,
          productName: r.product_name,
          unit: r.unit,
          totalQty: Number(r.total_qty),
          totalValue: Number(r.total_value),
        })),
      };
    }

    // Default: summary view — per-transfer header
    const results = await this.prisma.$queryRaw<any[]>`
      SELECT th.id, th.transfer_number, th.transfer_date, th.destination, th.status, th.operator,
             th.total_value,
             COUNT(td.id)::int as total_items
      FROM transfer_headers th
      LEFT JOIN transfer_details td ON td.transfer_header_id = th.id
      WHERE 1=1
        ${dto.dateFrom ? Prisma.sql`AND th.transfer_date >= ${new Date(dto.dateFrom)}::date` : Prisma.empty}
        ${dto.dateTo ? Prisma.sql`AND th.transfer_date <= ${new Date(dto.dateTo)}::date` : Prisma.empty}
      GROUP BY th.id, th.transfer_number, th.transfer_date, th.destination, th.status, th.operator, th.total_value
      ORDER BY th.transfer_date ASC
    `;

    return {
      data: results.map((r) => ({
        id: r.id,
        transferNumber: r.transfer_number,
        transferDate: r.transfer_date,
        destination: r.destination,
        status: r.status,
        operator: r.operator,
        totalValue: Number(r.total_value),
        totalItems: Number(r.total_items),
      })),
    };
  }

  // ====================================================================
  // 25. GET /api/reports/finance/profit-loss-annual
  // Annual P&L — 12-month breakdown for a given year
  // ====================================================================
  async financeProfitLossAnnual(year: number) {
    const months: any[] = [];
    const totals = { sales: 0, purchases: 0, expenses: 0, grossProfit: 0, netProfit: 0 };

    for (let month = 1; month <= 12; month++) {
      const startDate = new Date(year, month - 1, 1);
      const endDate = new Date(year, month, 0); // last day of month

      // Sales revenue
      const salesData = await this.prisma.$queryRaw<[{ revenue: string | null }]>`
        SELECT SUM(sd.sell_price * sd.quantity * (1 - sd.discount_pct / 100)) as revenue
        FROM sale_details sd
        JOIN sale_headers sh ON sh.id = sd.sale_header_id
        WHERE sh.sale_date >= ${startDate}::date AND sh.sale_date <= ${endDate}::date
      `;

      // Purchase cost
      const purchaseData = await this.prisma.$queryRaw<[{ cost: string | null }]>`
        SELECT SUM(pd.purchase_price * pd.quantity) as cost
        FROM purchase_details pd
        JOIN purchase_headers ph ON ph.id = pd.purchase_header_id
        WHERE ph.purchase_date >= ${startDate}::date AND ph.purchase_date <= ${endDate}::date
      `;

      // Expenses
      const expenseData = await this.prisma.$queryRaw<[{ total: string | null }]>`
        SELECT SUM(amount) as total
        FROM operational_expenses
        WHERE expense_date >= ${startDate}::date AND expense_date <= ${endDate}::date
      `;

      const sales = Number(salesData[0]?.revenue ?? 0);
      const purchases = Number(purchaseData[0]?.cost ?? 0);
      const expenses = Number(expenseData[0]?.total ?? 0);
      const grossProfit = sales - purchases;
      const netProfit = grossProfit - expenses;

      months.push({ month, sales, purchases, expenses, grossProfit, netProfit });
      totals.sales += sales;
      totals.purchases += purchases;
      totals.expenses += expenses;
      totals.grossProfit += grossProfit;
      totals.netProfit += netProfit;
    }

    return { year, months, totals };
  }

  // ====================================================================
  // Private helpers
  // ====================================================================
  private buildSaleDetailDateFilter(dto: ReportFilterDto) {
    if (!dto.dateFrom && !dto.dateTo) return {};
    const filter: any = {};
    if (dto.dateFrom) filter.gte = new Date(dto.dateFrom);
    if (dto.dateTo) filter.lte = new Date(dto.dateTo);
    return filter;
  }
}
