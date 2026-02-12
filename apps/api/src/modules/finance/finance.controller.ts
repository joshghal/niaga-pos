import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { FinanceService } from './finance.service';
import { CreateCashTransactionDto } from './dto/create-cash-transaction.dto';
import { CreateOperationalExpenseDto } from './dto/create-operational-expense.dto';
import { CreateCashierDepositDto } from './dto/create-cashier-deposit.dto';
import { CreateCustomerDepositDto } from './dto/create-customer-deposit.dto';
import { CreateCommissionPaymentDto } from './dto/create-commission-payment.dto';
import {
  QueryCashTransactionDto,
  QueryExpenseDto,
  QueryDateRangeDto,
} from './dto/query-finance.dto';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ParseUuidPipe } from '../../common/pipes/parse-uuid.pipe';

@Controller('finance')
export class FinanceController {
  constructor(private readonly financeService: FinanceService) {}

  // ------------------------------------------------------------------
  // Cash Transactions
  // ------------------------------------------------------------------
  @Roles(UserRole.admin, UserRole.super_admin)
  @Get('cash')
  async findCashTransactions(@Query() query: QueryCashTransactionDto) {
    return this.financeService.findCashTransactions(query);
  }

  @Roles(UserRole.admin, UserRole.super_admin)
  @Post('cash')
  @HttpCode(HttpStatus.CREATED)
  async createCashTransaction(
    @Body() dto: CreateCashTransactionDto,
    @CurrentUser('fullName') operator: string,
  ) {
    const transaction = await this.financeService.createCashTransaction(
      dto,
      operator,
    );
    return {
      message: `Kas ${dto.direction} berhasil dicatat`,
      data: transaction,
    };
  }

  /**
   * P2-GAP-05: Edit a manual cash transaction.
   * Only manual entries (referenceType = null) can be edited.
   */
  @Roles(UserRole.admin, UserRole.super_admin)
  @Put('cash/:id')
  @HttpCode(HttpStatus.OK)
  async updateCashTransaction(
    @Param('id', ParseUuidPipe) id: string,
    @Body() body: { amount?: number; description?: string; transactionDate?: string },
  ) {
    const result = await this.financeService.updateCashTransaction(id, body);
    return { message: 'Transaksi kas berhasil diubah', data: result };
  }

  /**
   * VB6 ref: FrmKas.frm line 860 — auto-generated kas entries cannot be deleted.
   * Only manual entries (referenceType = null) can be deleted.
   */
  @Roles(UserRole.admin, UserRole.super_admin)
  @Delete('cash/:id')
  @HttpCode(HttpStatus.OK)
  async deleteCashTransaction(@Param('id', ParseUuidPipe) id: string) {
    return this.financeService.deleteCashTransaction(id);
  }

  // ------------------------------------------------------------------
  // Operational Expenses
  // ------------------------------------------------------------------
  @Roles(UserRole.admin, UserRole.super_admin)
  @Get('expenses')
  async findOperationalExpenses(@Query() query: QueryExpenseDto) {
    return this.financeService.findOperationalExpenses(query);
  }

  @Roles(UserRole.admin, UserRole.super_admin)
  @Post('expenses')
  @HttpCode(HttpStatus.CREATED)
  async createOperationalExpense(
    @Body() dto: CreateOperationalExpenseDto,
    @CurrentUser('fullName') operator: string,
  ) {
    const expense = await this.financeService.createOperationalExpense(
      dto,
      operator,
    );
    return { message: 'Biaya operasional berhasil dicatat', data: expense };
  }

  /**
   * VB6 ref: FrmBiaya.frm — deleting an expense cascades to linked Kas Keluar entry.
   */
  @Roles(UserRole.admin, UserRole.super_admin)
  @Delete('expenses/:id')
  @HttpCode(HttpStatus.OK)
  async deleteOperationalExpense(@Param('id', ParseUuidPipe) id: string) {
    return this.financeService.deleteOperationalExpense(id);
  }

  // ------------------------------------------------------------------
  // Cashier Deposits
  // ------------------------------------------------------------------
  @Roles(UserRole.admin, UserRole.super_admin)
  @Get('cashier-deposits')
  async findCashierDeposits(@Query() query: QueryDateRangeDto) {
    return this.financeService.findCashierDeposits(query);
  }

  @Roles(UserRole.admin, UserRole.super_admin, UserRole.cashier)
  @Post('cashier-deposits')
  @HttpCode(HttpStatus.CREATED)
  async createCashierDeposit(
    @Body() dto: CreateCashierDepositDto,
    @CurrentUser('fullName') operator: string,
  ) {
    const deposit = await this.financeService.createCashierDeposit(
      dto,
      operator,
    );
    return { message: 'Setoran kasir berhasil dicatat', data: deposit };
  }

  // ------------------------------------------------------------------
  // Customer Deposits
  // ------------------------------------------------------------------
  @Roles(UserRole.admin, UserRole.super_admin)
  @Get('customer-deposits/:customerId')
  async findCustomerDeposits(
    @Param('customerId', ParseUuidPipe) customerId: string,
  ) {
    return this.financeService.findCustomerDeposits(customerId);
  }

  @Roles(UserRole.admin, UserRole.super_admin)
  @Post('customer-deposits')
  @HttpCode(HttpStatus.CREATED)
  async createCustomerDeposit(
    @Body() dto: CreateCustomerDepositDto,
    @CurrentUser('fullName') operator: string,
  ) {
    const deposit = await this.financeService.createCustomerDeposit(
      dto,
      operator,
    );
    return { message: 'Deposit pelanggan berhasil dicatat', data: deposit };
  }

  // ------------------------------------------------------------------
  // Commission Payments
  // ------------------------------------------------------------------
  @Roles(UserRole.admin, UserRole.super_admin)
  @Get('commissions')
  async findCommissionPayments(@Query() query: QueryDateRangeDto) {
    return this.financeService.findCommissionPayments(query);
  }

  @Roles(UserRole.admin, UserRole.super_admin)
  @Post('commissions')
  @HttpCode(HttpStatus.CREATED)
  async createCommissionPayment(
    @Body() dto: CreateCommissionPaymentDto,
    @CurrentUser('fullName') operator: string,
  ) {
    const payment = await this.financeService.createCommissionPayment(
      dto,
      operator,
    );
    return { message: 'Pembayaran komisi berhasil dicatat', data: payment };
  }

  // ------------------------------------------------------------------
  // P1-13: Cashier Summary
  // ------------------------------------------------------------------
  @Get('cashier-summary')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.super_admin, UserRole.admin, UserRole.cashier)
  async getCashierSummary(
    @Query('date') date: string,
    @Query('cashierId') cashierId?: string,
  ) {
    if (!date) {
      throw new BadRequestException('Parameter date wajib diisi');
    }
    return this.financeService.getCashierSummary(date, cashierId);
  }
}
