import { Controller, Get, Query } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { ReportsService } from './reports.service';
import { ReportFilterDto } from './dto/report-filter.dto';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  // ── Sales Reports ────────────────────────────────────────────────

  @Get('sales/by-customer')
  async salesByCustomer(
    @Query() dto: ReportFilterDto,
    @CurrentUser('role') role: UserRole,
  ) {
    return this.reportsService.salesByCustomer(dto, this.isAdmin(role));
  }

  @Get('sales/by-product')
  async salesByProduct(
    @Query() dto: ReportFilterDto,
    @CurrentUser('role') role: UserRole,
  ) {
    return this.reportsService.salesByProduct(dto, this.isAdmin(role));
  }

  @Get('sales/by-operator')
  async salesByOperator(
    @Query() dto: ReportFilterDto,
    @CurrentUser('role') role: UserRole,
  ) {
    return this.reportsService.salesByOperator(dto, this.isAdmin(role));
  }

  @Get('sales/by-salesman')
  async salesBySalesman(
    @Query() dto: ReportFilterDto,
    @CurrentUser('role') role: UserRole,
  ) {
    if (dto.detail === 'true') {
      return this.reportsService.salesBySalesmanDetailed(dto, this.isAdmin(role));
    }
    return this.reportsService.salesBySalesman(dto, this.isAdmin(role));
  }

  @Get('sales/by-category')
  async salesByCategory(
    @Query() dto: ReportFilterDto,
    @CurrentUser('role') role: UserRole,
  ) {
    return this.reportsService.salesByCategory(dto, this.isAdmin(role));
  }

  @Get('sales/daily-summary')
  async salesDailySummary(
    @Query() dto: ReportFilterDto,
    @CurrentUser('role') role: UserRole,
  ) {
    return this.reportsService.salesDailySummary(dto, this.isAdmin(role));
  }

  @Get('sales/detailed')
  async salesDetailed(
    @Query() dto: ReportFilterDto,
    @CurrentUser('role') role: UserRole,
  ) {
    return this.reportsService.salesDetailed(dto, this.isAdmin(role));
  }

  // ── Purchase Reports ─────────────────────────────────────────────

  @Get('purchases/by-supplier')
  async purchasesBySupplier(@Query() dto: ReportFilterDto) {
    return this.reportsService.purchasesBySupplier(dto);
  }

  @Get('purchases/by-product')
  async purchasesByProduct(@Query() dto: ReportFilterDto) {
    return this.reportsService.purchasesByProduct(dto);
  }

  @Get('purchases/detailed')
  async purchasesDetailed(@Query() dto: ReportFilterDto) {
    return this.reportsService.purchasesDetailed(dto);
  }

  // ── Return Reports ───────────────────────────────────────────────

  @Get('returns/sales')
  async returnsSales(
    @Query() dto: ReportFilterDto,
    @CurrentUser('role') role: UserRole,
  ) {
    return this.reportsService.returnsSales(dto, this.isAdmin(role));
  }

  @Get('returns/purchases')
  async returnsPurchases(@Query() dto: ReportFilterDto) {
    return this.reportsService.returnsPurchases(dto);
  }

  // ── Finance Reports ──────────────────────────────────────────────

  @Get('finance/collections')
  async financeCollections(@Query() dto: ReportFilterDto) {
    return this.reportsService.financeCollections(dto);
  }

  @Get('finance/cashier-settlement')
  async financeCashierSettlement(@Query() dto: ReportFilterDto) {
    return this.reportsService.financeCashierSettlement(dto);
  }

  @Roles(UserRole.admin, UserRole.super_admin)
  @Get('finance/profit-loss')
  async financeProfitLoss(@Query() dto: ReportFilterDto) {
    return this.reportsService.financeProfitLoss(dto);
  }

  // ── Inventory Reports ────────────────────────────────────────────

  @Get('inventory/stock-valuation')
  async inventoryStockValuation(@Query() dto: ReportFilterDto) {
    return this.reportsService.inventoryStockValuation(dto);
  }

  @Get('inventory/adjustments')
  async inventoryAdjustments(@Query() dto: ReportFilterDto) {
    return this.reportsService.inventoryAdjustments(dto);
  }

  // ── Aging Reports ────────────────────────────────────────────────

  @Roles(UserRole.super_admin, UserRole.admin)
  @Get('ar-aging')
  async arAging() {
    return this.reportsService.arAging();
  }

  @Roles(UserRole.super_admin, UserRole.admin)
  @Get('ap-aging')
  async apAging() {
    return this.reportsService.apAging();
  }

  @Get('stock-card')
  async stockCard(
    @Query('productId') productId: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.reportsService.stockCard(productId, startDate, endDate);
  }

  // ── Tax Reports ──────────────────────────────────────────────────

  @Roles(UserRole.admin, UserRole.super_admin)
  @Get('tax/pkp')
  async taxPkp(@Query() dto: ReportFilterDto) {
    return this.reportsService.taxPkp(dto);
  }

  // ── Customer x Product Cross Report ─────────────────────────────

  @Get('sales/customer-product')
  async salesCustomerProduct(@Query() dto: ReportFilterDto) {
    return this.reportsService.salesCustomerProduct(dto);
  }

  // ── Transfer Reports ────────────────────────────────────────────

  @Get('inventory/transfers')
  async inventoryTransfers(@Query() dto: ReportFilterDto) {
    return this.reportsService.inventoryTransfers(dto);
  }

  // ── Annual P&L ─────────────────────────────────────────────────

  @Roles(UserRole.admin, UserRole.super_admin)
  @Get('finance/profit-loss-annual')
  async financeProfitLossAnnual(@Query() dto: ReportFilterDto) {
    const year = dto.year ?? new Date().getFullYear();
    return this.reportsService.financeProfitLossAnnual(year);
  }

  // ── Voided Invoices Report ────────────────────────────────────────

  @Get('voided-invoices')
  async voidedInvoices(
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.reportsService.voidedInvoices(from, to);
  }

  // ── Helper ───────────────────────────────────────────────────────

  private isAdmin(role: UserRole): boolean {
    return role === UserRole.admin || role === UserRole.super_admin;
  }
}
