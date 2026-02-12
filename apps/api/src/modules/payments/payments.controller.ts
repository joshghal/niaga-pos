import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { PaymentsService } from './payments.service';
import { CreateReceivablePaymentDto } from './dto/create-receivable-payment.dto';
import { CreatePayablePaymentDto } from './dto/create-payable-payment.dto';
import { CreateBatchPaymentDto } from './dto/create-batch-payment.dto';
import { CreateMultiReceivablePaymentDto } from './dto/create-multi-receivable-payment.dto';
import { CreateMultiPayablePaymentDto } from './dto/create-multi-payable-payment.dto';
import {
  QueryReceivablePaymentDto,
  QueryPayablePaymentDto,
  QueryOutstandingInvoicesDto,
} from './dto/query-payment.dto';
import {
  CreateReceivableGiroDto,
  CreatePayableGiroDto,
} from './dto/create-giro.dto';
import { QueryGiroDto } from './dto/query-giro.dto';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ParseUuidPipe } from '../../common/pipes/parse-uuid.pipe';

@Controller('payments')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  // ------------------------------------------------------------------
  // GET /api/payments/receivables — paginated AR payments
  // ------------------------------------------------------------------
  @Roles(UserRole.admin, UserRole.super_admin, UserRole.cashier)
  @Get('receivables')
  async findReceivablePayments(@Query() query: QueryReceivablePaymentDto) {
    return this.paymentsService.findReceivablePayments(query);
  }

  // ------------------------------------------------------------------
  // GET /api/payments/receivables/outstanding — outstanding sale invoices
  // ------------------------------------------------------------------
  @Roles(UserRole.admin, UserRole.super_admin, UserRole.cashier)
  @Get('receivables/outstanding')
  async getOutstandingSaleInvoices(@Query() query: QueryOutstandingInvoicesDto) {
    return this.paymentsService.getOutstandingSaleInvoices(query);
  }

  // ------------------------------------------------------------------
  // POST /api/payments/receivables/multi — pay multiple sale invoices
  // ------------------------------------------------------------------
  @Roles(UserRole.admin, UserRole.super_admin, UserRole.cashier)
  @Post('receivables/multi')
  @HttpCode(HttpStatus.CREATED)
  async createMultiReceivablePayment(
    @Body() dto: CreateMultiReceivablePaymentDto,
    @CurrentUser('fullName') operator: string,
  ) {
    const result = await this.paymentsService.payReceivableMulti(dto, operator);
    return {
      message: `Pembayaran piutang multi-faktur berhasil — ${result.payments.length} faktur terbayar`,
      data: result,
    };
  }

  // ------------------------------------------------------------------
  // POST /api/payments/receivables — pay a sale invoice (piutang)
  // ------------------------------------------------------------------
  @Roles(UserRole.admin, UserRole.super_admin, UserRole.cashier)
  @Post('receivables')
  @HttpCode(HttpStatus.CREATED)
  async createReceivablePayment(
    @Body() dto: CreateReceivablePaymentDto,
    @CurrentUser('fullName') operator: string,
  ) {
    const payment = await this.paymentsService.createReceivablePayment(
      dto,
      operator,
    );

    return {
      message: payment.isFullyPaid
        ? 'Pembayaran piutang berhasil — faktur LUNAS'
        : 'Pembayaran piutang berhasil',
      data: payment,
    };
  }

  // ------------------------------------------------------------------
  // POST /api/payments/receivables/batch — batch AR payment
  // ------------------------------------------------------------------
  @Roles(UserRole.admin, UserRole.super_admin, UserRole.cashier)
  @Post('receivables/batch')
  @HttpCode(HttpStatus.CREATED)
  async createBatchReceivablePayment(
    @Body() dto: CreateBatchPaymentDto,
    @CurrentUser('fullName') operator: string,
  ) {
    const result =
      await this.paymentsService.createBatchReceivablePayment(dto, operator);
    return {
      message: `Pembayaran batch berhasil — ${result.settledInvoices.length} faktur terbayar`,
      data: result,
    };
  }

  // ------------------------------------------------------------------
  // GET /api/payments/payables — paginated AP payments
  // ------------------------------------------------------------------
  @Roles(UserRole.admin, UserRole.super_admin)
  @Get('payables')
  async findPayablePayments(@Query() query: QueryPayablePaymentDto) {
    return this.paymentsService.findPayablePayments(query);
  }

  // ------------------------------------------------------------------
  // GET /api/payments/payables/outstanding — outstanding purchase invoices
  // ------------------------------------------------------------------
  @Roles(UserRole.admin, UserRole.super_admin)
  @Get('payables/outstanding')
  async getOutstandingPurchaseInvoices(
    @Query() query: QueryOutstandingInvoicesDto,
  ) {
    return this.paymentsService.getOutstandingPurchaseInvoices(query);
  }

  // ------------------------------------------------------------------
  // POST /api/payments/payables/multi — pay multiple purchase invoices
  // ------------------------------------------------------------------
  @Roles(UserRole.admin, UserRole.super_admin)
  @Post('payables/multi')
  @HttpCode(HttpStatus.CREATED)
  async createMultiPayablePayment(
    @Body() dto: CreateMultiPayablePaymentDto,
    @CurrentUser('fullName') operator: string,
  ) {
    const result = await this.paymentsService.payPayableMulti(dto, operator);
    return {
      message: `Pembayaran hutang multi-faktur berhasil — ${result.payments.length} faktur terbayar`,
      data: result,
    };
  }

  // ------------------------------------------------------------------
  // POST /api/payments/payables — pay a purchase invoice (hutang)
  // ------------------------------------------------------------------
  @Roles(UserRole.admin, UserRole.super_admin)
  @Post('payables')
  @HttpCode(HttpStatus.CREATED)
  async createPayablePayment(
    @Body() dto: CreatePayablePaymentDto,
    @CurrentUser('fullName') operator: string,
  ) {
    const payment = await this.paymentsService.createPayablePayment(
      dto,
      operator,
    );

    return {
      message: payment.isFullyPaid
        ? 'Pembayaran hutang berhasil — faktur LUNAS'
        : 'Pembayaran hutang berhasil',
      data: payment,
    };
  }

  // ==================================================================
  // GIRO — Receivable (piutang giro from customers)
  // ==================================================================

  @Roles(UserRole.admin, UserRole.super_admin)
  @Get('giros/receivables')
  async findReceivableGiros(@Query() query: QueryGiroDto) {
    return this.paymentsService.findReceivableGiros(query);
  }

  // ------------------------------------------------------------------
  // GET /api/payments/giros/due-today — giros due today
  // ------------------------------------------------------------------
  @Roles(UserRole.admin, UserRole.super_admin)
  @Get('giros/due-today')
  async getGirosDueToday() {
    return this.paymentsService.getGirosDueToday();
  }

  @Roles(UserRole.admin, UserRole.super_admin)
  @Post('giros/receivables')
  @HttpCode(HttpStatus.CREATED)
  async createReceivableGiro(@Body() dto: CreateReceivableGiroDto) {
    const giro = await this.paymentsService.createReceivableGiro(dto);
    return { message: 'Giro piutang berhasil dibuat', data: giro };
  }

  @Roles(UserRole.admin, UserRole.super_admin)
  @Patch('giros/receivables/:id/clear')
  async clearReceivableGiro(
    @Param('id', ParseUuidPipe) id: string,
    @CurrentUser('fullName') operator: string,
  ) {
    const giro = await this.paymentsService.clearReceivableGiro(id, operator);
    return { message: 'Giro piutang berhasil dicairkan', data: giro };
  }

  @Roles(UserRole.admin, UserRole.super_admin)
  @Patch('giros/receivables/:id/bounce')
  async bounceReceivableGiro(
    @Param('id', ParseUuidPipe) id: string,
    @CurrentUser('fullName') operator: string,
  ) {
    const giro = await this.paymentsService.bounceReceivableGiro(id, operator);
    return { message: 'Giro piutang ditolak', data: giro };
  }

  // ==================================================================
  // GIRO — Payable (hutang giro to suppliers)
  // ==================================================================

  @Roles(UserRole.admin, UserRole.super_admin)
  @Get('giros/payables')
  async findPayableGiros(@Query() query: QueryGiroDto) {
    return this.paymentsService.findPayableGiros(query);
  }

  @Roles(UserRole.admin, UserRole.super_admin)
  @Post('giros/payables')
  @HttpCode(HttpStatus.CREATED)
  async createPayableGiro(@Body() dto: CreatePayableGiroDto) {
    const giro = await this.paymentsService.createPayableGiro(dto);
    return { message: 'Giro hutang berhasil dibuat', data: giro };
  }

  @Roles(UserRole.admin, UserRole.super_admin)
  @Patch('giros/payables/:id/clear')
  async clearPayableGiro(
    @Param('id', ParseUuidPipe) id: string,
    @CurrentUser('fullName') operator: string,
  ) {
    const giro = await this.paymentsService.clearPayableGiro(id, operator);
    return { message: 'Giro hutang berhasil dicairkan', data: giro };
  }

  @Roles(UserRole.admin, UserRole.super_admin)
  @Patch('giros/payables/:id/bounce')
  async bouncePayableGiro(
    @Param('id', ParseUuidPipe) id: string,
    @CurrentUser('fullName') operator: string,
  ) {
    const giro = await this.paymentsService.bouncePayableGiro(id, operator);
    return { message: 'Giro hutang ditolak', data: giro };
  }
}
