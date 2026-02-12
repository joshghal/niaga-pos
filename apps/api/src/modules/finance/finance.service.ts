import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import Decimal from 'decimal.js';
import { PrismaService } from '../../prisma/prisma.service';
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

@Injectable()
export class FinanceService {
  private readonly logger = new Logger(FinanceService.name);

  constructor(private readonly prisma: PrismaService) {}

  // ====================================================================
  // Cash Transactions (Kas Masuk / Kas Keluar)
  // ====================================================================

  async createCashTransaction(dto: CreateCashTransactionDto, operator: string) {
    const code = await this.generateCashCode(
      this.prisma,
      new Date(dto.transactionDate),
      dto.direction,
    );

    const transaction = await this.prisma.cashTransaction.create({
      data: {
        transactionCode: code,
        transactionDate: new Date(dto.transactionDate),
        direction: dto.direction,
        amount: dto.amount,
        description: dto.description ?? null,
        operator,
      },
    });

    this.logger.log(
      `Kas ${dto.direction} ${code}: Rp ${dto.amount} oleh ${operator}`,
    );

    return transaction;
  }

  /**
   * Create a cash transaction within an existing Prisma interactive transaction.
   * Used by other services (sales, payments) to auto-post kas entries.
   */
  async createCashEntryInTx(
    tx: any,
    params: {
      date: Date;
      direction: 'masuk' | 'keluar';
      amount: number;
      description: string;
      operator: string;
      referenceType?: string;
      referenceId?: string;
    },
  ) {
    const code = await this.generateCashCode(tx, params.date, params.direction);

    const entry = await tx.cashTransaction.create({
      data: {
        transactionCode: code,
        transactionDate: params.date,
        direction: params.direction,
        amount: params.amount,
        description: params.description,
        operator: params.operator,
        referenceType: params.referenceType ?? null,
        referenceId: params.referenceId ?? null,
      },
    });

    this.logger.log(
      `Kas ${params.direction} ${code}: Rp ${params.amount} oleh ${params.operator} (auto)`,
    );

    return entry;
  }

  /**
   * P2-GAP-05: Update a manual cash transaction.
   * Only manual entries (referenceType = null) can be edited.
   */
  async updateCashTransaction(
    id: string,
    body: { amount?: number; description?: string; transactionDate?: string },
  ) {
    const entry = await this.prisma.cashTransaction.findUnique({
      where: { id },
    });

    if (!entry) {
      throw new NotFoundException(`Transaksi kas dengan ID ${id} tidak ditemukan`);
    }

    if (entry.referenceType) {
      throw new BadRequestException('Kas hasil transaksi tidak bisa diubah');
    }

    const updateData: any = {};
    if (body.amount !== undefined) updateData.amount = body.amount;
    if (body.description !== undefined) updateData.description = body.description;
    if (body.transactionDate) updateData.transactionDate = new Date(body.transactionDate);

    const updated = await this.prisma.cashTransaction.update({
      where: { id },
      data: updateData,
    });

    this.logger.log(`Kas manual ${id} diubah`);

    return updated;
  }

  /**
   * Delete a manual cash transaction.
   * VB6 ref: FrmKas.frm line 860 — auto-generated kas entries (referenceType != null)
   * cannot be deleted: "Kas Hasil Transaksi Tidak Bisa Dihapus"
   */
  async deleteCashTransaction(id: string) {
    const entry = await this.prisma.cashTransaction.findUnique({
      where: { id },
      select: { id: true, referenceType: true },
    });

    if (!entry) {
      throw new NotFoundException(`Transaksi kas dengan ID ${id} tidak ditemukan`);
    }

    if (entry.referenceType) {
      throw new BadRequestException('Kas hasil transaksi tidak bisa dihapus');
    }

    await this.prisma.cashTransaction.delete({ where: { id } });

    this.logger.log(`Kas manual ${id} dihapus`);

    return { message: 'Transaksi kas berhasil dihapus' };
  }

  async findCashTransactions(query: QueryCashTransactionDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.CashTransactionWhereInput = {};

    if (query.direction) {
      where.direction = query.direction as any;
    }
    if (query.dateFrom || query.dateTo) {
      where.transactionDate = {};
      if (query.dateFrom) where.transactionDate.gte = new Date(query.dateFrom);
      if (query.dateTo) where.transactionDate.lte = new Date(query.dateTo);
    }

    const sortBy = query.sortBy ?? 'createdAt';
    const sortOrder = query.sortOrder ?? 'desc';

    const [data, total] = await Promise.all([
      this.prisma.cashTransaction.findMany({
        where,
        orderBy: { [sortBy]: sortOrder },
        skip,
        take: limit,
      }),
      this.prisma.cashTransaction.count({ where }),
    ]);

    // Calculate summary
    const allInPeriod = await this.prisma.cashTransaction.findMany({
      where,
      select: { direction: true, amount: true },
    });

    let totalIn = new Decimal(0);
    let totalOut = new Decimal(0);
    for (const t of allInPeriod) {
      if (t.direction === 'masuk') totalIn = totalIn.plus(new Decimal(t.amount));
      else totalOut = totalOut.plus(new Decimal(t.amount));
    }

    return {
      data,
      summary: {
        totalIn: totalIn.toNumber(),
        totalOut: totalOut.toNumber(),
        balance: totalIn.minus(totalOut).toNumber(),
      },
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  // ====================================================================
  // Operational Expenses (Biaya Operasional)
  // VB6 ref: FrmBiaya.frm lines 806-809 — "Kas" checkbox links to Kas Keluar
  // ====================================================================

  async createOperationalExpense(
    dto: CreateOperationalExpenseDto,
    operator: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const expense = await tx.operationalExpense.create({
        data: {
          expenseDate: new Date(dto.expenseDate),
          description: dto.description,
          amount: dto.amount,
          category: dto.category ?? null,
          operator,
          // DEV-FIN-07: Store hasKasEntry flag when expense creates a kas keluar entry
          hasKasEntry: dto.createKasEntry === true,
        },
      });

      // VB6: When "Kas" checkbox is checked, also insert a Kas Keluar entry
      if (dto.createKasEntry) {
        await this.createCashEntryInTx(tx, {
          date: new Date(dto.expenseDate),
          direction: 'keluar',
          amount: dto.amount,
          description: `Biaya operasional: ${dto.description}`,
          operator,
          referenceType: 'operational_expense',
          referenceId: expense.id,
        });
      }

      return expense;
    });
  }

  /**
   * Delete an operational expense and cascade-delete any associated kas entry.
   * VB6 ref: FrmBiaya.frm — deleting an expense also deletes linked Kas Keluar.
   */
  async deleteOperationalExpense(id: string) {
    const expense = await this.prisma.operationalExpense.findUnique({
      where: { id },
    });

    if (!expense) {
      throw new NotFoundException(
        `Biaya operasional dengan ID ${id} tidak ditemukan`,
      );
    }

    return this.prisma.$transaction(async (tx) => {
      // Cascade-delete associated kas entry (linked by referenceType + referenceId)
      await tx.cashTransaction.deleteMany({
        where: {
          referenceType: 'operational_expense',
          referenceId: id,
        },
      });

      await tx.operationalExpense.delete({ where: { id } });

      this.logger.log(`Biaya operasional ${id} dihapus beserta kas terkait`);

      return { message: 'Biaya operasional berhasil dihapus' };
    });
  }

  async findOperationalExpenses(query: QueryExpenseDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.OperationalExpenseWhereInput = {};

    if (query.category) {
      where.category = query.category;
    }
    if (query.dateFrom || query.dateTo) {
      where.expenseDate = {};
      if (query.dateFrom) where.expenseDate.gte = new Date(query.dateFrom);
      if (query.dateTo) where.expenseDate.lte = new Date(query.dateTo);
    }

    const sortBy = query.sortBy ?? 'createdAt';
    const sortOrder = query.sortOrder ?? 'desc';

    const [data, total] = await Promise.all([
      this.prisma.operationalExpense.findMany({
        where,
        orderBy: { [sortBy]: sortOrder },
        skip,
        take: limit,
      }),
      this.prisma.operationalExpense.count({ where }),
    ]);

    return {
      data,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  // ====================================================================
  // Cashier Deposits (Setoran Kasir)
  // ====================================================================

  async createCashierDeposit(dto: CreateCashierDepositDto, operator: string) {
    const referenceNo = await this.generateDepositNumber(
      new Date(dto.depositDate),
    );

    return this.prisma.cashierDeposit.create({
      data: {
        referenceNo,
        depositDate: new Date(dto.depositDate),
        amount: dto.amount,
        operator,
        cashierName: dto.cashierName ?? null,
      },
    });
  }

  async findCashierDeposits(query: QueryDateRangeDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.CashierDepositWhereInput = {};

    if (query.dateFrom || query.dateTo) {
      where.depositDate = {};
      if (query.dateFrom) where.depositDate.gte = new Date(query.dateFrom);
      if (query.dateTo) where.depositDate.lte = new Date(query.dateTo);
    }

    const [data, total] = await Promise.all([
      this.prisma.cashierDeposit.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.cashierDeposit.count({ where }),
    ]);

    return {
      data,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  // ====================================================================
  // Customer Deposits (Titipan Pelanggan — credit/debit balance)
  // ====================================================================

  async createCustomerDeposit(dto: CreateCustomerDepositDto, operator: string) {
    const customer = await this.prisma.customer.findUnique({
      where: { id: dto.customerId },
      select: { id: true, code: true, name: true },
    });

    if (!customer) {
      throw new NotFoundException(
        `Pelanggan dengan ID ${dto.customerId} tidak ditemukan`,
      );
    }

    // DEV-FIN-16: UMUM customer blocked from deposits
    // VB6 ref: FrmDeposit.frm:406
    if (customer.code === 'UMUM') {
      throw new BadRequestException(
        'Pelanggan UMUM tidak dapat melakukan deposit',
      );
    }

    const creditAmount = new Decimal(dto.creditAmount ?? 0);
    const debitAmount = new Decimal(dto.debitAmount ?? 0);

    if (creditAmount.eq(0) && debitAmount.eq(0)) {
      throw new BadRequestException(
        'Jumlah kredit atau debit harus diisi',
      );
    }

    // VB6 ref: FrmDeposit.frm line 379-383 — validate debit doesn't exceed balance
    if (debitAmount.gt(0)) {
      const deposits = await this.prisma.customerDeposit.aggregate({
        where: { customerId: dto.customerId },
        _sum: { creditAmount: true, debitAmount: true },
      });
      const balance = new Decimal(deposits._sum.creditAmount || 0).minus(
        new Decimal(deposits._sum.debitAmount || 0),
      );
      if (debitAmount.gt(balance)) {
        throw new BadRequestException('Jumlah tarikan melebihi saldo deposit');
      }
    }

    const receiptNumber = await this.generateCustomerDepositNumber(
      new Date(dto.depositDate),
    );

    // DEV-FIN-11: Wrap in transaction for atomic kas entry — VB6: FrmDeposit.frm:406-426
    return this.prisma.$transaction(async (tx) => {
      const deposit = await tx.customerDeposit.create({
        data: {
          receiptNumber,
          depositDate: new Date(dto.depositDate),
          customerId: dto.customerId,
          creditAmount: creditAmount.toNumber(),
          debitAmount: debitAmount.toNumber(),
          source: dto.source ?? null,
          notes: dto.notes ?? null,
          operator,
        },
        include: {
          customer: { select: { id: true, code: true, name: true } },
        },
      });

      // B9: Kas entries for deposits — optional gate (VB6: FrmDeposit.frm:406-426)
      if (dto.createKasEntry === true) {
        if (creditAmount.gt(0)) {
          await this.createCashEntryInTx(tx, {
            date: new Date(dto.depositDate),
            direction: 'masuk',
            amount: creditAmount.toNumber(),
            description: `Deposit pelanggan ${deposit.customer.name} - ${receiptNumber}`,
            operator,
            referenceType: 'customer_deposit',
            referenceId: deposit.id,
          });
        }
        if (debitAmount.gt(0)) {
          await this.createCashEntryInTx(tx, {
            date: new Date(dto.depositDate),
            direction: 'keluar',
            amount: debitAmount.toNumber(),
            description: `Penarikan deposit ${deposit.customer.name} - ${receiptNumber}`,
            operator,
            referenceType: 'customer_deposit',
            referenceId: deposit.id,
          });
        }
      }

      // DEV-FIN-12: Update Customer.depositBalance atomically
      // net = credit - debit for this transaction
      const netChange = creditAmount.minus(debitAmount);
      if (!netChange.eq(0)) {
        if (netChange.gt(0)) {
          await tx.customer.update({
            where: { id: dto.customerId },
            data: { depositBalance: { increment: netChange.toNumber() } },
          });
        } else {
          await tx.customer.update({
            where: { id: dto.customerId },
            data: { depositBalance: { decrement: netChange.abs().toNumber() } },
          });
        }
      }

      // DEV-FIN-12: Verify consistency — Customer.depositBalance should match SUM(credit - debit)
      const updatedCustomer = await tx.customer.findUnique({
        where: { id: dto.customerId },
        select: { depositBalance: true },
      });
      const allDeposits = await tx.customerDeposit.aggregate({
        where: { customerId: dto.customerId },
        _sum: { creditAmount: true, debitAmount: true },
      });
      const expectedBalance = new Decimal(allDeposits._sum.creditAmount || 0)
        .minus(new Decimal(allDeposits._sum.debitAmount || 0));
      const actualBalance = new Decimal(updatedCustomer!.depositBalance);

      if (!actualBalance.eq(expectedBalance)) {
        this.logger.warn(
          `Deposit balance inconsistency for customer ${dto.customerId}: ` +
          `actual=${actualBalance}, expected=${expectedBalance}. Auto-correcting.`,
        );
        await tx.customer.update({
          where: { id: dto.customerId },
          data: { depositBalance: expectedBalance.toNumber() },
        });
      }

      return deposit;
    });
  }

  async findCustomerDeposits(customerId: string) {
    const customer = await this.prisma.customer.findUnique({
      where: { id: customerId },
      select: { id: true, code: true, name: true },
    });

    if (!customer) {
      throw new NotFoundException(
        `Pelanggan dengan ID ${customerId} tidak ditemukan`,
      );
    }

    const deposits = await this.prisma.customerDeposit.findMany({
      where: { customerId },
      orderBy: { createdAt: 'desc' },
    });

    // Calculate running balance
    let balance = new Decimal(0);
    for (const d of deposits) {
      balance = balance.plus(new Decimal(d.creditAmount)).minus(new Decimal(d.debitAmount));
    }

    return {
      customer,
      data: deposits,
      balance: balance.toNumber(),
    };
  }

  // ====================================================================
  // Commission Payments (Pembayaran Komisi Sales)
  // ====================================================================

  /**
   * VB6 ref: FrmPembayaranKomisi.frm lines 579-583
   * Commission payment ALWAYS creates a Biaya Operasional record.
   * DEV-FIN-19: If saleHeaderId provided, validates sale exists and salesman matches.
   * DEV-FIN-21: If "Kas" checkbox is checked (createKasEntry === true), also creates Kas Keluar.
   * VB6 default is unchecked, so createKasEntry defaults to false (opt-in).
   */
  async createCommissionPayment(
    dto: CreateCommissionPaymentDto,
    operator: string,
  ) {
    const salesman = await this.prisma.salesman.findUnique({
      where: { id: dto.salesmanId },
      select: { id: true, code: true, name: true, isActive: true },
    });

    if (!salesman) {
      throw new NotFoundException(
        `Salesman dengan ID ${dto.salesmanId} tidak ditemukan`,
      );
    }

    return this.prisma.$transaction(async (tx) => {
      // DEV-FIN-19: Validate saleHeaderId if provided (per-invoice commission tracking)
      if (dto.saleHeaderId) {
        const saleHeader = await tx.saleHeader.findUnique({
          where: { id: dto.saleHeaderId },
          select: { id: true, salesmanId: true },
        });

        if (!saleHeader) {
          throw new NotFoundException(
            `Faktur penjualan dengan ID ${dto.saleHeaderId} tidak ditemukan`,
          );
        }

        if (saleHeader.salesmanId !== dto.salesmanId) {
          throw new BadRequestException(
            'Salesman pada faktur tidak sesuai dengan salesman yang dipilih',
          );
        }
      }

      // DEV-P0-04: Auto-generate KS- reference number
      const referenceNo = await this.generateCommissionNumber(tx, new Date(dto.paymentDate));

      // 1. Create CommissionPayment record
      const payment = await tx.commissionPayment.create({
        data: {
          referenceNo,
          paymentDate: new Date(dto.paymentDate),
          salesmanId: dto.salesmanId,
          saleHeaderId: dto.saleHeaderId ?? null,
          amount: dto.amount,
          operator,
        },
        include: {
          salesman: { select: { id: true, code: true, name: true } },
        },
      });

      // 2. VB6: ALWAYS create a Biaya Operasional record
      const expense = await tx.operationalExpense.create({
        data: {
          expenseDate: new Date(dto.paymentDate),
          description: `Komisi sales ${salesman.name}`,
          amount: dto.amount,
          category: 'komisi',
          operator,
        },
      });

      // 3. DEV-FIN-21: VB6 default is unchecked — opt-in, not opt-out
      if (dto.createKasEntry === true) {
        await this.createCashEntryInTx(tx, {
          date: new Date(dto.paymentDate),
          direction: 'keluar',
          amount: dto.amount,
          description: `Komisi sales ${salesman.name}`,
          operator,
          referenceType: 'commission_payment',
          referenceId: payment.id,
        });
      }

      return payment;
    });
  }

  async findCommissionPayments(query: QueryDateRangeDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.CommissionPaymentWhereInput = {};

    if (query.dateFrom || query.dateTo) {
      where.paymentDate = {};
      if (query.dateFrom) where.paymentDate.gte = new Date(query.dateFrom);
      if (query.dateTo) where.paymentDate.lte = new Date(query.dateTo);
    }

    const [data, total] = await Promise.all([
      this.prisma.commissionPayment.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        include: {
          salesman: { select: { id: true, code: true, name: true } },
        },
      }),
      this.prisma.commissionPayment.count({ where }),
    ]);

    return {
      data,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  // ====================================================================
  // P1-13: Cashier End-of-Day Summary
  // ====================================================================

  async getCashierSummary(date: string, cashierId?: string) {
    const targetDate = new Date(date);
    const nextDate = new Date(date);
    nextDate.setDate(nextDate.getDate() + 1);

    const operatorFilter = cashierId ? Prisma.sql`AND sh.operator = ${cashierId}` : Prisma.empty;

    const [salesResult, returnsResult, expensesResult, depositsResult] = await Promise.all([
      this.prisma.$queryRaw<[{total: string}]>`
        SELECT COALESCE(SUM(total), 0) as total FROM sale_headers sh
        WHERE sh.sale_date >= ${targetDate}::date AND sh.sale_date < ${nextDate}::date
        AND sh.payment_type = 'tunai' ${operatorFilter}
      `,
      this.prisma.$queryRaw<[{total: string}]>`
        SELECT COALESCE(SUM(return_value), 0) as total FROM sale_returns sr
        WHERE sr.return_date >= ${targetDate}::date AND sr.return_date < ${nextDate}::date
        ${cashierId ? Prisma.sql`AND sr.operator = ${cashierId}` : Prisma.empty}
      `,
      this.prisma.$queryRaw<[{total: string}]>`
        SELECT COALESCE(SUM(amount), 0) as total FROM cash_transactions ct
        WHERE ct.transaction_date >= ${targetDate}::date AND ct.transaction_date < ${nextDate}::date
        AND ct.direction = 'keluar'
        ${cashierId ? Prisma.sql`AND ct.operator = ${cashierId}` : Prisma.empty}
      `,
      this.prisma.$queryRaw<[{total: string}]>`
        SELECT COALESCE(SUM(amount), 0) as total FROM cashier_deposits cd
        WHERE cd.deposit_date >= ${targetDate}::date AND cd.deposit_date < ${nextDate}::date
        ${cashierId ? Prisma.sql`AND cd.cashier_name = ${cashierId}` : Prisma.empty}
      `,
    ]);

    const salesTotal = Number(salesResult[0].total);
    const returnsTotal = Number(returnsResult[0].total);
    const expensesTotal = Number(expensesResult[0].total);
    const depositsReceived = Number(depositsResult[0].total);
    const expectedCash = salesTotal - returnsTotal - expensesTotal;

    return {
      date,
      cashierId: cashierId ?? 'all',
      salesTotal,
      returnsTotal,
      expensesTotal,
      depositsReceived,
      expectedCash,
      difference: expectedCash - depositsReceived,
    };
  }

  // ====================================================================
  // Number generators
  // ====================================================================

  private async generateCashCode(db: any, date: Date, direction: string): Promise<string> {
    const prefix = direction === 'masuk' ? 'KM' : 'KK';
    const dateStr = date.toISOString().slice(2, 10).replace(/-/g, '');
    const fullPrefix = `${prefix}-${dateStr}`;

    const last = await db.cashTransaction.findFirst({
      where: { transactionCode: { startsWith: fullPrefix } },
      orderBy: { transactionCode: 'desc' },
      select: { transactionCode: true },
    });

    let seq = 1;
    if (last && last.transactionCode) {
      const lastSeq = parseInt(last.transactionCode.slice(-4) || '0', 10);
      seq = lastSeq + 1;
    }
    return `${fullPrefix}${seq.toString().padStart(4, '0')}`;
  }

  private async generateDepositNumber(date: Date): Promise<string> {
    const dateStr = date.toISOString().slice(2, 10).replace(/-/g, '');
    const prefix = `NS-${dateStr}`;

    const last = await this.prisma.cashierDeposit.findFirst({
      where: { referenceNo: { startsWith: prefix } },
      orderBy: { referenceNo: 'desc' },
      select: { referenceNo: true },
    });

    let seq = 1;
    if (last) {
      const lastSeq = parseInt(last.referenceNo.slice(-4) || '0', 10);
      seq = lastSeq + 1;
    }
    return `${prefix}${seq.toString().padStart(4, '0')}`;
  }

  private async generateCommissionNumber(db: any, date: Date): Promise<string> {
    const dateStr = date.toISOString().slice(2, 10).replace(/-/g, '');
    const prefix = `KS-${dateStr}`;

    const last = await db.commissionPayment.findFirst({
      where: { referenceNo: { startsWith: prefix } },
      orderBy: { referenceNo: 'desc' },
      select: { referenceNo: true },
    });

    let seq = 1;
    if (last && last.referenceNo) {
      const lastSeq = parseInt(last.referenceNo.slice(-4) || '0', 10);
      seq = lastSeq + 1;
    }
    return `${prefix}${seq.toString().padStart(4, '0')}`;
  }

  private async generateCustomerDepositNumber(date: Date): Promise<string> {
    const dateStr = date.toISOString().slice(2, 10).replace(/-/g, '');
    const prefix = `DP-${dateStr}`;

    const last = await this.prisma.customerDeposit.findFirst({
      where: { receiptNumber: { startsWith: prefix } },
      orderBy: { receiptNumber: 'desc' },
      select: { receiptNumber: true },
    });

    let seq = 1;
    if (last) {
      const lastSeq = parseInt(last.receiptNumber.slice(-4) || '0', 10);
      seq = lastSeq + 1;
    }
    return `${prefix}${seq.toString().padStart(4, '0')}`;
  }
}
