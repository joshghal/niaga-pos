import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import Decimal from 'decimal.js';
import { PrismaService } from '../../prisma/prisma.service';
import { FinanceService } from '../finance/finance.service';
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
import {
  recalculateCustomerAr,
  recalculateSupplierAp,
} from '../../common/helpers/balance-recalculation.helper';

export interface PaginatedResult<T> {
  data: T[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly financeService: FinanceService,
  ) {}

  // ====================================================================
  // createReceivablePayment — pay a kredit sale invoice (piutang)
  // ====================================================================

  async createReceivablePayment(
    dto: CreateReceivablePaymentDto,
    operator: string,
  ) {
    const sale = await this.prisma.saleHeader.findUnique({
      where: { id: dto.saleHeaderId },
      select: {
        id: true,
        invoiceNumber: true,
        total: true,
        downPayment: true,
        settlement: true,
        customerId: true,
        paymentType: true,
        receivablePayments: {
          select: { amount: true },
        },
      },
    });

    if (!sale) {
      throw new NotFoundException(
        `Faktur penjualan dengan ID ${dto.saleHeaderId} tidak ditemukan`,
      );
    }

    if (sale.settlement === 'lunas') {
      throw new BadRequestException('Faktur ini sudah lunas');
    }

    if (!sale.customerId) {
      throw new BadRequestException(
        'Faktur tanpa pelanggan tidak bisa dibayar melalui piutang',
      );
    }

    // PAY-03: Calculate total already paid (excluding DP which is tracked separately)
    const totalPaid = sale.receivablePayments.reduce(
      (sum, p) => sum.plus(new Decimal(p.amount)),
      new Decimal(0),
    );
    const invoiceTotal = new Decimal(sale.total);
    const dp = new Decimal(sale.downPayment);
    const outstanding = invoiceTotal.minus(dp).minus(totalPaid);
    const paymentAmount = new Decimal(dto.amount);

    if (paymentAmount.gt(outstanding)) {
      throw new BadRequestException(
        `Pembayaran melebihi sisa tagihan. Sisa: ${outstanding.toFixed(2)}, dibayar: ${paymentAmount.toFixed(2)}`,
      );
    }

    return this.prisma.$transaction(async (tx) => {
      // C1: Deposit payment validation
      if (dto.paymentMethod === 'deposit') {
        const deposits = await tx.customerDeposit.findMany({
          where: { customerId: sale.customerId! },
          select: { creditAmount: true, debitAmount: true },
        });
        let depositBalance = new Decimal(0);
        for (const d of deposits) {
          depositBalance = depositBalance
            .plus(new Decimal(d.creditAmount))
            .minus(new Decimal(d.debitAmount));
        }
        if (depositBalance.lt(paymentAmount)) {
          throw new BadRequestException(
            `Saldo deposit tidak cukup. Saldo: ${depositBalance.toFixed(2)}, dibayar: ${paymentAmount.toFixed(2)}`,
          );
        }
      }

      const receiptNumber = await this.generateReceivableReceiptNumber(
        tx,
        new Date(dto.paymentDate),
      );

      const payment = await tx.receivablePayment.create({
        data: {
          receiptNumber,
          saleHeaderId: dto.saleHeaderId,
          paymentDate: new Date(dto.paymentDate),
          amount: paymentAmount.toNumber(),
          paymentMethod: dto.paymentMethod ?? null,
          operator,
          fromDeposit: dto.paymentMethod === 'deposit' ? paymentAmount.toNumber() : 0,
        },
        include: {
          saleHeader: {
            select: {
              id: true,
              invoiceNumber: true,
              total: true,
              settlement: true,
              customer: { select: { id: true, code: true, name: true } },
            },
          },
        },
      });

      // C1: Create deposit debit entry
      if (dto.paymentMethod === 'deposit') {
        const dpDateStr = new Date(dto.paymentDate)
          .toISOString()
          .slice(2, 10)
          .replace(/-/g, '');
        const dpPrefix = `DP-${dpDateStr}`;
        const lastDp = await tx.customerDeposit.findFirst({
          where: { receiptNumber: { startsWith: dpPrefix } },
          orderBy: { receiptNumber: 'desc' },
          select: { receiptNumber: true },
        });
        let dpSeq = 1;
        if (lastDp) {
          dpSeq =
            parseInt(lastDp.receiptNumber.slice(-4) || '0', 10) + 1;
        }
        const dpReceiptNo = `${dpPrefix}${dpSeq.toString().padStart(4, '0')}`;

        await tx.customerDeposit.create({
          data: {
            receiptNumber: dpReceiptNo,
            depositDate: new Date(dto.paymentDate),
            customerId: sale.customerId!,
            creditAmount: 0,
            debitAmount: paymentAmount.toNumber(),
            source: `Pembayaran piutang ${sale.invoiceNumber}`,
            operator,
          },
        });
      }

      // P0-5: Handle giro payment method
      if (dto.paymentMethod === 'giro') {
        if (!dto.giroNumber) {
          throw new BadRequestException('Nomor giro wajib diisi');
        }
        if (!dto.giroDueDate) {
          throw new BadRequestException('Tanggal jatuh tempo giro wajib diisi');
        }
        await tx.receivableGiro.create({
          data: {
            giroNumber: dto.giroNumber,
            customerId: sale.customerId!,
            amount: paymentAmount.toNumber(),
            dueDate: new Date(dto.giroDueDate),
            saleHeaderId: dto.saleHeaderId,
            status: 'belum_cair',
          },
        });
        // Don't create kas entry for giro payments
      }

      // PAY-03: Check if fully paid now (DP + all payments >= total)
      const newTotalPaid = totalPaid.plus(paymentAmount);
      const isFullyPaid = dp.plus(newTotalPaid).gte(invoiceTotal);

      // VB6: FrmPiutang.frm — Terbayar += payment amount (consistent with giro clearing)
      const saleUpdate: any = {
        totalPaid: { increment: paymentAmount.toNumber() },
      };
      if (isFullyPaid) {
        saleUpdate.settlement = 'lunas';
      }
      await tx.saleHeader.update({
        where: { id: dto.saleHeaderId },
        data: saleUpdate,
      });

      // A1: SUM-based AR recalculation (VB6 alignment)
      await recalculateCustomerAr(tx, sale.customerId!);

      // VB6: FrmPiutang.frm line 2596 — every cash AR payment creates a Kas Masuk entry
      // EXCEPTION: deposit payments create a Deposit debit instead (no Kas entry)
      // EXCEPTION: giro payments create a receivableGiro record instead (no Kas entry)
      if (dto.paymentMethod !== 'deposit' && dto.paymentMethod !== 'giro') {
        let description = `Pembayaran piutang dari faktur ${sale.invoiceNumber}, kwitansi ${receiptNumber}`;
        // P0-5: Include bank name for transfer payments
        if (dto.paymentMethod === 'transfer' && dto.bankName) {
          description += ` - ${dto.bankName}`;
        }
        await tx.cashTransaction.create({
          data: {
            transactionDate: new Date(dto.paymentDate),
            direction: 'masuk',
            amount: paymentAmount.toNumber(),
            description,
            operator,
            referenceType: 'receivable_payment',
            referenceId: payment.id,
          },
        });
      }

      this.logger.log(
        `Pembayaran piutang ${receiptNumber}: ${sale.invoiceNumber} — Rp ${paymentAmount.toFixed(0)} oleh ${operator}${isFullyPaid ? ' (LUNAS)' : ''}`,
      );

      return {
        ...payment,
        isFullyPaid,
        remainingAfterPayment: outstanding.minus(paymentAmount).toNumber(),
      };
    });
  }

  // ====================================================================
  // findReceivablePayments — paginated list
  // ====================================================================

  async findReceivablePayments(
    query: QueryReceivablePaymentDto,
  ): Promise<PaginatedResult<any>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.ReceivablePaymentWhereInput = {};

    if (query.search) {
      where.receiptNumber = { contains: query.search, mode: 'insensitive' };
    }
    if (query.customerId) {
      where.saleHeader = { customerId: query.customerId };
    }
    if (query.dateFrom || query.dateTo) {
      where.paymentDate = {};
      if (query.dateFrom) where.paymentDate.gte = new Date(query.dateFrom);
      if (query.dateTo) where.paymentDate.lte = new Date(query.dateTo);
    }

    const sortBy = query.sortBy ?? 'createdAt';
    const sortOrder = query.sortOrder ?? 'desc';
    const orderBy: Prisma.ReceivablePaymentOrderByWithRelationInput = {
      [sortBy]: sortOrder,
    };

    const [data, total] = await Promise.all([
      this.prisma.receivablePayment.findMany({
        where,
        orderBy,
        skip,
        take: limit,
        include: {
          saleHeader: {
            select: {
              id: true,
              invoiceNumber: true,
              total: true,
              settlement: true,
              customer: { select: { id: true, code: true, name: true } },
            },
          },
        },
      }),
      this.prisma.receivablePayment.count({ where }),
    ]);

    return {
      data,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  // ====================================================================
  // getOutstandingSaleInvoices — kredit invoices that are belum_lunas
  // ====================================================================

  async getOutstandingSaleInvoices(query: QueryOutstandingInvoicesDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.SaleHeaderWhereInput = {
      settlement: 'belum_lunas',
    };

    if (query.customerId) {
      where.customerId = query.customerId;
    }

    const [data, total] = await Promise.all([
      this.prisma.saleHeader.findMany({
        where,
        orderBy: { saleDate: 'asc' },
        skip,
        take: limit,
        select: {
          id: true,
          invoiceNumber: true,
          saleDate: true,
          total: true,
          settlement: true,
          paymentType: true,
          customer: { select: { id: true, code: true, name: true } },
          receivablePayments: { select: { amount: true } },
        },
      }),
      this.prisma.saleHeader.count({ where }),
    ]);

    // Compute outstanding for each invoice
    const enriched = data.map((inv) => {
      const paid = inv.receivablePayments.reduce(
        (sum, p) => sum.plus(new Decimal(p.amount)),
        new Decimal(0),
      );
      const outstanding = new Decimal(inv.total).minus(paid);
      return {
        id: inv.id,
        invoiceNumber: inv.invoiceNumber,
        saleDate: inv.saleDate,
        total: Number(inv.total),
        totalPaid: paid.toNumber(),
        outstanding: outstanding.toNumber(),
        settlement: inv.settlement,
        customer: inv.customer,
      };
    });

    return {
      data: enriched,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  // ====================================================================
  // createPayablePayment — pay a kredit purchase invoice (hutang)
  // ====================================================================

  async createPayablePayment(
    dto: CreatePayablePaymentDto,
    operator: string,
  ) {
    const purchase = await this.prisma.purchaseHeader.findUnique({
      where: { id: dto.purchaseHeaderId },
      select: {
        id: true,
        invoiceNumber: true,
        total: true,
        downPayment: true,
        settlement: true,
        supplierId: true,
        purchaseType: true,
        payablePayments: {
          select: { amount: true },
        },
      },
    });

    if (!purchase) {
      throw new NotFoundException(
        `Faktur pembelian dengan ID ${dto.purchaseHeaderId} tidak ditemukan`,
      );
    }

    if (purchase.settlement === 'lunas') {
      throw new BadRequestException('Faktur ini sudah lunas');
    }

    // PAY-03: Calculate total already paid (excluding DP which is tracked separately)
    const totalPaid = purchase.payablePayments.reduce(
      (sum, p) => sum.plus(new Decimal(p.amount)),
      new Decimal(0),
    );
    const invoiceTotal = new Decimal(purchase.total);
    const purchaseDp = new Decimal(purchase.downPayment);
    const outstanding = invoiceTotal.minus(purchaseDp).minus(totalPaid);
    const paymentAmount = new Decimal(dto.amount);

    if (paymentAmount.gt(outstanding)) {
      throw new BadRequestException(
        `Pembayaran melebihi sisa tagihan. Sisa: ${outstanding.toFixed(2)}, dibayar: ${paymentAmount.toFixed(2)}`,
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const receiptNumber = await this.generatePayableReceiptNumber(
        tx,
        new Date(dto.paymentDate),
      );

      const payment = await tx.payablePayment.create({
        data: {
          receiptNumber,
          purchaseHeaderId: dto.purchaseHeaderId,
          paymentDate: new Date(dto.paymentDate),
          amount: paymentAmount.toNumber(),
          operator,
        },
        include: {
          purchaseHeader: {
            select: {
              id: true,
              invoiceNumber: true,
              total: true,
              settlement: true,
              supplier: { select: { id: true, code: true, name: true } },
            },
          },
        },
      });

      // PAY-03: Check if fully paid (DP + all payments >= total)
      const newTotalPaid = totalPaid.plus(paymentAmount);
      const isFullyPaid = purchaseDp.plus(newTotalPaid).gte(invoiceTotal);

      if (isFullyPaid) {
        await tx.purchaseHeader.update({
          where: { id: dto.purchaseHeaderId },
          data: { settlement: 'lunas' },
        });
      }

      // A2: SUM-based AP recalculation (VB6 alignment)
      await recalculateSupplierAp(tx, purchase.supplierId);

      // DEV-PAY-23: VB6 FrmHutang.frm line 2381 — "Kas" checkbox opt-in (default: no kas)
      // P1-11: Create kas entry for AP payments when opted in
      if (dto.createKasEntry === true) {
        await tx.cashTransaction.create({
          data: {
            transactionDate: new Date(dto.paymentDate),
            direction: 'keluar',
            amount: paymentAmount.toNumber(),
            description: `Pembayaran hutang ke faktur ${purchase.invoiceNumber}, kwitansi ${receiptNumber}`,
            operator,
            referenceType: 'payable_payment',
            referenceId: payment.id,
          },
        });
      }

      this.logger.log(
        `Pembayaran hutang ${receiptNumber}: ${purchase.invoiceNumber} — Rp ${paymentAmount.toFixed(0)} oleh ${operator}${isFullyPaid ? ' (LUNAS)' : ''}`,
      );

      return {
        ...payment,
        isFullyPaid,
        remainingAfterPayment: outstanding.minus(paymentAmount).toNumber(),
      };
    });
  }

  // ====================================================================
  // findPayablePayments — paginated list
  // ====================================================================

  async findPayablePayments(
    query: QueryPayablePaymentDto,
  ): Promise<PaginatedResult<any>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.PayablePaymentWhereInput = {};

    if (query.search) {
      where.receiptNumber = { contains: query.search, mode: 'insensitive' };
    }
    if (query.supplierId) {
      where.purchaseHeader = { supplierId: query.supplierId };
    }
    if (query.dateFrom || query.dateTo) {
      where.paymentDate = {};
      if (query.dateFrom) where.paymentDate.gte = new Date(query.dateFrom);
      if (query.dateTo) where.paymentDate.lte = new Date(query.dateTo);
    }

    const sortBy = query.sortBy ?? 'createdAt';
    const sortOrder = query.sortOrder ?? 'desc';
    const orderBy: Prisma.PayablePaymentOrderByWithRelationInput = {
      [sortBy]: sortOrder,
    };

    const [data, total] = await Promise.all([
      this.prisma.payablePayment.findMany({
        where,
        orderBy,
        skip,
        take: limit,
        include: {
          purchaseHeader: {
            select: {
              id: true,
              invoiceNumber: true,
              total: true,
              settlement: true,
              supplier: { select: { id: true, code: true, name: true } },
            },
          },
        },
      }),
      this.prisma.payablePayment.count({ where }),
    ]);

    return {
      data,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  // ====================================================================
  // getOutstandingPurchaseInvoices — kredit purchases that are belum_lunas
  // ====================================================================

  async getOutstandingPurchaseInvoices(query: QueryOutstandingInvoicesDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.PurchaseHeaderWhereInput = {
      settlement: 'belum_lunas',
    };

    if (query.supplierId) {
      where.supplierId = query.supplierId;
    }

    const [data, total] = await Promise.all([
      this.prisma.purchaseHeader.findMany({
        where,
        orderBy: { purchaseDate: 'asc' },
        skip,
        take: limit,
        select: {
          id: true,
          invoiceNumber: true,
          purchaseDate: true,
          total: true,
          settlement: true,
          purchaseType: true,
          supplier: { select: { id: true, code: true, name: true } },
          payablePayments: { select: { amount: true } },
        },
      }),
      this.prisma.purchaseHeader.count({ where }),
    ]);

    const enriched = data.map((inv) => {
      const paid = inv.payablePayments.reduce(
        (sum, p) => sum.plus(new Decimal(p.amount)),
        new Decimal(0),
      );
      const outstanding = new Decimal(inv.total).minus(paid);
      return {
        id: inv.id,
        invoiceNumber: inv.invoiceNumber,
        purchaseDate: inv.purchaseDate,
        total: Number(inv.total),
        totalPaid: paid.toNumber(),
        outstanding: outstanding.toNumber(),
        settlement: inv.settlement,
        supplier: inv.supplier,
      };
    });

    return {
      data: enriched,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  // ====================================================================
  // GIRO — Receivable (from customers, reduces AR when cleared)
  // ====================================================================

  async createReceivableGiro(dto: CreateReceivableGiroDto) {
    // P1-12: Validate amount > 0
    if (dto.amount <= 0) {
      throw new BadRequestException('Jumlah giro harus > 0');
    }

    // MISS-PAY-03: Unique giro number validation
    const existingGiro = await this.prisma.receivableGiro.findFirst({
      where: { giroNumber: dto.giroNumber },
    });
    if (existingGiro) {
      throw new ConflictException('Nomor giro sudah digunakan');
    }

    // Validate customer exists
    const customer = await this.prisma.customer.findUnique({
      where: { id: dto.customerId },
      select: { id: true, code: true, name: true },
    });
    if (!customer) {
      throw new NotFoundException(
        `Pelanggan dengan ID ${dto.customerId} tidak ditemukan`,
      );
    }

    // Validate sale header if provided
    if (dto.saleHeaderId) {
      const sale = await this.prisma.saleHeader.findUnique({
        where: { id: dto.saleHeaderId },
        select: { id: true },
      });
      if (!sale) {
        throw new NotFoundException(
          `Faktur penjualan dengan ID ${dto.saleHeaderId} tidak ditemukan`,
        );
      }
    }

    return this.prisma.receivableGiro.create({
      data: {
        giroNumber: dto.giroNumber,
        customerId: dto.customerId,
        amount: dto.amount,
        dueDate: new Date(dto.dueDate),
        recipient: dto.recipient ?? null,
        saleHeaderId: dto.saleHeaderId ?? null,
        notes: dto.notes ?? null,
        status: 'belum_cair',
      },
      include: {
        customer: { select: { id: true, code: true, name: true } },
      },
    });
  }

  async findReceivableGiros(query: QueryGiroDto): Promise<PaginatedResult<any>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.ReceivableGiroWhereInput = {};

    if (query.search) {
      where.giroNumber = { contains: query.search, mode: 'insensitive' };
    }
    if (query.status) {
      where.status = query.status as any;
    }
    if (query.dueDateFrom || query.dueDateTo) {
      where.dueDate = {};
      if (query.dueDateFrom) where.dueDate.gte = new Date(query.dueDateFrom);
      if (query.dueDateTo) where.dueDate.lte = new Date(query.dueDateTo);
    }

    const sortBy = query.sortBy ?? 'dueDate';
    const sortOrder = query.sortOrder ?? 'asc';
    const orderBy: Prisma.ReceivableGiroOrderByWithRelationInput = {
      [sortBy]: sortOrder,
    };

    const [data, total] = await Promise.all([
      this.prisma.receivableGiro.findMany({
        where,
        orderBy,
        skip,
        take: limit,
        include: {
          customer: { select: { id: true, code: true, name: true } },
          saleHeader: { select: { id: true, invoiceNumber: true } },
        },
      }),
      this.prisma.receivableGiro.count({ where }),
    ]);

    return {
      data,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async clearReceivableGiro(giroId: string, operator: string) {
    const giro = await this.prisma.receivableGiro.findUnique({
      where: { id: giroId },
      select: { id: true, giroNumber: true, status: true, amount: true, customerId: true, saleHeaderId: true },
    });

    if (!giro) {
      throw new NotFoundException(`Giro dengan ID ${giroId} tidak ditemukan`);
    }
    if (giro.status !== 'belum_cair') {
      throw new BadRequestException(
        `Giro ${giro.giroNumber} tidak bisa dicairkan (status: ${giro.status})`,
      );
    }

    return this.prisma.$transaction(async (tx) => {
      // DEV-PAY-17: Validate giro amount <= customer AR — VB6: FrmGiro.frm:1049-1053
      const customer = await tx.customer.findUnique({
        where: { id: giro.customerId },
        select: { outstandingAr: true },
      });
      if (customer && new Decimal(customer.outstandingAr).lt(new Decimal(giro.amount))) {
        throw new BadRequestException(
          `Nilai giro (${giro.amount}) melebihi sisa piutang pelanggan (${customer.outstandingAr})`,
        );
      }

      const updated = await tx.receivableGiro.update({
        where: { id: giroId },
        data: {
          status: 'cair',
          receivedDate: new Date(),
        },
        include: {
          customer: { select: { id: true, code: true, name: true } },
        },
      });

      // A1: SUM-based AR recalculation after giro clearing (VB6 alignment)
      // Note: recalculation happens AFTER sale header totalPaid is updated below
      // so we defer it to after the sale header update

      // VB6: FrmGiro.frm lines 1041-1068 — giro clearing updates linked sale header
      // Updates Penjualan_Umum.Terbayar += NilaiGiro, and if fully paid, sets Pelunasan = 'Lunas'
      // VB6 does NOT create a Kas entry on giro clearing
      if (giro.saleHeaderId) {
        // DEV-PAY-18: Validate giro doesn't over-pay invoice — VB6: FrmGiro.frm:1070-1078
        const sale = await tx.saleHeader.findUnique({
          where: { id: giro.saleHeaderId },
          select: { total: true, totalPaid: true },
        });
        if (sale) {
          const remaining = new Decimal(sale.total).minus(new Decimal(sale.totalPaid));
          if (new Decimal(giro.amount).gt(remaining)) {
            throw new BadRequestException(
              `Nilai giro (${giro.amount}) melebihi sisa tagihan faktur (${remaining.toFixed(2)})`,
            );
          }
        }

        await tx.saleHeader.update({
          where: { id: giro.saleHeaderId },
          data: {
            totalPaid: { increment: Number(giro.amount) },
          },
        });
        // Check if fully paid -> flip to lunas
        if (sale && new Decimal(sale.totalPaid).plus(new Decimal(giro.amount)).gte(new Decimal(sale.total))) {
          await tx.saleHeader.update({
            where: { id: giro.saleHeaderId },
            data: { settlement: 'lunas' },
          });
        }
      }

      // A1: SUM-based AR recalculation (VB6 alignment) — after sale header updated
      await recalculateCustomerAr(tx, giro.customerId);

      this.logger.log(
        `Giro piutang ${giro.giroNumber} dicairkan — Rp ${giro.amount} oleh ${operator}`,
      );

      return updated;
    });
  }

  async bounceReceivableGiro(giroId: string, operator: string) {
    const giro = await this.prisma.receivableGiro.findUnique({
      where: { id: giroId },
      select: { id: true, giroNumber: true, status: true },
    });

    if (!giro) {
      throw new NotFoundException(`Giro dengan ID ${giroId} tidak ditemukan`);
    }
    if (giro.status !== 'belum_cair') {
      throw new BadRequestException(
        `Giro ${giro.giroNumber} tidak bisa ditolak (status: ${giro.status})`,
      );
    }

    this.logger.log(
      `Giro piutang ${giro.giroNumber} ditolak oleh ${operator}`,
    );

    return this.prisma.receivableGiro.update({
      where: { id: giroId },
      data: { status: 'tolak' },
      include: {
        customer: { select: { id: true, code: true, name: true } },
      },
    });
  }

  // ====================================================================
  // GIRO — Payable (to suppliers, reduces AP when cleared)
  // ====================================================================

  async createPayableGiro(dto: CreatePayableGiroDto) {
    // P1-12: Validate amount > 0
    if (dto.amount <= 0) {
      throw new BadRequestException('Jumlah giro harus > 0');
    }

    // MISS-PAY-03: Unique giro number validation
    const existingGiro = await this.prisma.payableGiro.findFirst({
      where: { giroNumber: dto.giroNumber },
    });
    if (existingGiro) {
      throw new ConflictException('Nomor giro sudah digunakan');
    }

    const supplier = await this.prisma.supplier.findUnique({
      where: { id: dto.supplierId },
      select: { id: true, code: true, name: true },
    });
    if (!supplier) {
      throw new NotFoundException(
        `Supplier dengan ID ${dto.supplierId} tidak ditemukan`,
      );
    }

    if (dto.purchaseHeaderId) {
      const purchase = await this.prisma.purchaseHeader.findUnique({
        where: { id: dto.purchaseHeaderId },
        select: { id: true },
      });
      if (!purchase) {
        throw new NotFoundException(
          `Faktur pembelian dengan ID ${dto.purchaseHeaderId} tidak ditemukan`,
        );
      }
    }

    return this.prisma.payableGiro.create({
      data: {
        giroNumber: dto.giroNumber,
        supplierId: dto.supplierId,
        amount: dto.amount,
        dueDate: new Date(dto.dueDate),
        payer: dto.payer ?? null,
        purchaseHeaderId: dto.purchaseHeaderId ?? null,
        notes: dto.notes ?? null,
        status: 'belum_cair',
      },
      include: {
        supplier: { select: { id: true, code: true, name: true } },
      },
    });
  }

  async findPayableGiros(query: QueryGiroDto): Promise<PaginatedResult<any>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.PayableGiroWhereInput = {};

    if (query.search) {
      where.giroNumber = { contains: query.search, mode: 'insensitive' };
    }
    if (query.status) {
      where.status = query.status as any;
    }
    if (query.dueDateFrom || query.dueDateTo) {
      where.dueDate = {};
      if (query.dueDateFrom) where.dueDate.gte = new Date(query.dueDateFrom);
      if (query.dueDateTo) where.dueDate.lte = new Date(query.dueDateTo);
    }

    const sortBy = query.sortBy ?? 'dueDate';
    const sortOrder = query.sortOrder ?? 'asc';
    const orderBy: Prisma.PayableGiroOrderByWithRelationInput = {
      [sortBy]: sortOrder,
    };

    const [data, total] = await Promise.all([
      this.prisma.payableGiro.findMany({
        where,
        orderBy,
        skip,
        take: limit,
        include: {
          supplier: { select: { id: true, code: true, name: true } },
          purchaseHeader: { select: { id: true, invoiceNumber: true } },
        },
      }),
      this.prisma.payableGiro.count({ where }),
    ]);

    return {
      data,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async clearPayableGiro(giroId: string, operator: string) {
    const giro = await this.prisma.payableGiro.findUnique({
      where: { id: giroId },
      select: { id: true, giroNumber: true, status: true, amount: true, supplierId: true, purchaseHeaderId: true },
    });

    if (!giro) {
      throw new NotFoundException(`Giro dengan ID ${giroId} tidak ditemukan`);
    }
    if (giro.status !== 'belum_cair') {
      throw new BadRequestException(
        `Giro ${giro.giroNumber} tidak bisa dicairkan (status: ${giro.status})`,
      );
    }

    return this.prisma.$transaction(async (tx) => {
      // DEV-PAY-17: Validate giro amount <= supplier AP — VB6: FrmGiro.frm
      const supplier = await tx.supplier.findUnique({
        where: { id: giro.supplierId },
        select: { outstandingAp: true },
      });
      if (supplier && new Decimal(supplier.outstandingAp).lt(new Decimal(giro.amount))) {
        throw new BadRequestException(
          `Nilai giro (${giro.amount}) melebihi sisa hutang supplier (${supplier.outstandingAp})`,
        );
      }

      const updated = await tx.payableGiro.update({
        where: { id: giroId },
        data: {
          status: 'cair',
          receivedDate: new Date(),
        },
        include: {
          supplier: { select: { id: true, code: true, name: true } },
        },
      });

      // VB6: FrmGiro.frm — giro clearing updates linked purchase header
      // VB6 does NOT create a Kas entry on giro clearing
      if (giro.purchaseHeaderId) {
        // Check total payments + cleared giros against purchase total
        const purchase = await tx.purchaseHeader.findUnique({
          where: { id: giro.purchaseHeaderId },
          select: {
            total: true,
            payablePayments: { select: { amount: true } },
          },
        });
        if (purchase) {
          const totalPaidPayments = purchase.payablePayments.reduce(
            (sum, p) => sum.plus(new Decimal(p.amount)),
            new Decimal(0),
          );
          // DEV-PAY-18: Validate giro doesn't over-pay purchase invoice — VB6: FrmGiro.frm
          const remaining = new Decimal(purchase.total).minus(totalPaidPayments);
          if (new Decimal(giro.amount).gt(remaining)) {
            throw new BadRequestException(
              `Nilai giro (${giro.amount}) melebihi sisa tagihan faktur pembelian (${remaining.toFixed(2)})`,
            );
          }
          // Include this giro clearing in the calculation
          const totalPaidWithGiro = totalPaidPayments.plus(Number(giro.amount));
          if (totalPaidWithGiro.gte(new Decimal(purchase.total))) {
            await tx.purchaseHeader.update({
              where: { id: giro.purchaseHeaderId },
              data: { settlement: 'lunas' },
            });
          }
        }
      }

      // A2: SUM-based AP recalculation (VB6 alignment)
      await recalculateSupplierAp(tx, giro.supplierId);

      this.logger.log(
        `Giro hutang ${giro.giroNumber} dicairkan — Rp ${giro.amount} oleh ${operator}`,
      );

      return updated;
    });
  }

  async bouncePayableGiro(giroId: string, operator: string) {
    const giro = await this.prisma.payableGiro.findUnique({
      where: { id: giroId },
      select: { id: true, giroNumber: true, status: true },
    });

    if (!giro) {
      throw new NotFoundException(`Giro dengan ID ${giroId} tidak ditemukan`);
    }
    if (giro.status !== 'belum_cair') {
      throw new BadRequestException(
        `Giro ${giro.giroNumber} tidak bisa ditolak (status: ${giro.status})`,
      );
    }

    this.logger.log(
      `Giro hutang ${giro.giroNumber} ditolak oleh ${operator}`,
    );

    return this.prisma.payableGiro.update({
      where: { id: giroId },
      data: { status: 'tolak' },
      include: {
        supplier: { select: { id: true, code: true, name: true } },
      },
    });
  }

  // ====================================================================
  // C2: Batch AR payments — pay multiple invoices at once
  // ====================================================================

  async createBatchReceivablePayment(
    dto: CreateBatchPaymentDto,
    operator: string,
  ) {
    const customer = await this.prisma.customer.findUnique({
      where: { id: dto.customerId },
      select: { id: true, code: true, name: true },
    });
    if (!customer) {
      throw new NotFoundException(
        `Pelanggan dengan ID ${dto.customerId} tidak ditemukan`,
      );
    }

    return this.prisma.$transaction(async (tx) => {
      // VB6: FrmPiutang.frm Lunas_Click() lines 1683-1738
      // Force-settles ALL old invoices (before current month) regardless of payment amount
      // Each invoice gets its own payment record for the full remaining amount
      const now = new Date();
      const firstDayOfMonth = new Date(Date.UTC(now.getFullYear(), now.getMonth(), 1));

      // Find all belum_lunas invoices for this customer before current month
      const invoices = await tx.saleHeader.findMany({
        where: {
          customerId: dto.customerId,
          settlement: 'belum_lunas',
          saleDate: { lt: firstDayOfMonth },
        },
        orderBy: { saleDate: 'asc' },
        include: {
          receivablePayments: { select: { amount: true } },
        },
      });

      const settledInvoices: any[] = [];
      let totalSettled = new Decimal(0);

      // DEV-PAY-22: VB6 FrmPiutang.frm Lunas_Click() — batch settlement creates payment records per invoice
      for (const invoice of invoices) {
        const totalPaid = invoice.receivablePayments.reduce(
          (sum, p) => sum.plus(new Decimal(p.amount)),
          new Decimal(0),
        );
        // DEV-PAY-07: Account for down payment already made on kredit invoices
        const outstanding = new Decimal(invoice.total)
          .minus(new Decimal(invoice.downPayment))
          .minus(totalPaid);
        if (outstanding.lte(0)) continue;

        // Create payment record for each settled invoice (VB6: TambahData "Pembayaran_Penjualan")
        const receiptNumber = await this.generateReceivableReceiptNumber(
          tx,
          new Date(dto.paymentDate),
        );
        await tx.receivablePayment.create({
          data: {
            receiptNumber,
            saleHeaderId: invoice.id,
            paymentDate: new Date(dto.paymentDate),
            amount: outstanding.toNumber(),
            paymentMethod: 'batch_settlement',
            operator: 'system',
          },
        });

        // Force settle to lunas + update totalPaid
        await tx.saleHeader.update({
          where: { id: invoice.id },
          data: {
            settlement: 'lunas',
            totalPaid: new Decimal(invoice.total).toNumber(),
          },
        });

        settledInvoices.push({
          invoiceId: invoice.id,
          invoiceNumber: invoice.invoiceNumber,
          invoiceTotal: Number(invoice.total),
          amountSettled: outstanding.toNumber(),
          receiptNumber,
        });

        totalSettled = totalSettled.plus(outstanding);
      }

      // A1: SUM-based AR recalculation (VB6 alignment)
      await recalculateCustomerAr(tx, dto.customerId);

      return {
        customer,
        totalSettled: totalSettled.toNumber(),
        settledInvoices,
      };
    });
  }

  // ====================================================================
  // F1: Giro due today
  // ====================================================================

  async getGirosDueToday() {
    // VB6: FrmMenu.frm line 650 — Jatuh_tempo <= [today] with <= operator catches overdue giros
    const todayStr = new Date().toISOString().slice(0, 10);
    const tomorrow = new Date(todayStr + 'T00:00:00.000Z');
    tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);

    const [receivableGiros, payableGiros] = await Promise.all([
      this.prisma.receivableGiro.findMany({
        where: {
          dueDate: { lt: tomorrow },
          status: 'belum_cair',
        },
        include: {
          customer: { select: { id: true, code: true, name: true } },
        },
      }),
      this.prisma.payableGiro.findMany({
        where: {
          dueDate: { lt: tomorrow },
          status: 'belum_cair',
        },
        include: {
          supplier: { select: { id: true, code: true, name: true } },
        },
      }),
    ]);

    return {
      data: [
        ...receivableGiros.map((g) => ({ ...g, type: 'receivable' as const })),
        ...payableGiros.map((g) => ({ ...g, type: 'payable' as const })),
      ],
      summary: {
        receivableCount: receivableGiros.length,
        payableCount: payableGiros.length,
        totalCount: receivableGiros.length + payableGiros.length,
      },
    };
  }

  // ====================================================================
  // payReceivableMulti — pay multiple sale invoices in one transaction
  // ====================================================================

  async payReceivableMulti(
    dto: CreateMultiReceivablePaymentDto,
    operator: string,
  ) {
    if (!dto.allocations || dto.allocations.length === 0) {
      throw new BadRequestException('Allocations tidak boleh kosong');
    }

    return this.prisma.$transaction(async (tx) => {
      const results: any[] = [];

      for (const alloc of dto.allocations) {
        const sale = await tx.saleHeader.findUnique({
          where: { id: alloc.saleHeaderId },
          select: {
            id: true,
            invoiceNumber: true,
            total: true,
            downPayment: true,
            settlement: true,
            customerId: true,
            receivablePayments: { select: { amount: true } },
          },
        });

        if (!sale) {
          throw new NotFoundException(
            `Faktur penjualan dengan ID ${alloc.saleHeaderId} tidak ditemukan`,
          );
        }

        if (sale.settlement === 'lunas') {
          throw new BadRequestException(
            `Faktur ${sale.invoiceNumber} sudah lunas`,
          );
        }

        if (!sale.customerId) {
          throw new BadRequestException(
            `Faktur ${sale.invoiceNumber} tanpa pelanggan tidak bisa dibayar melalui piutang`,
          );
        }

        const totalPaid = sale.receivablePayments.reduce(
          (sum, p) => sum.plus(new Decimal(p.amount)),
          new Decimal(0),
        );
        const outstanding = new Decimal(sale.total)
          .minus(new Decimal(sale.downPayment))
          .minus(totalPaid);
        const paymentAmount = new Decimal(alloc.amount);

        if (paymentAmount.gt(outstanding)) {
          throw new BadRequestException(
            `Pembayaran melebihi sisa tagihan faktur ${sale.invoiceNumber}. Sisa: ${outstanding.toFixed(2)}, dibayar: ${paymentAmount.toFixed(2)}`,
          );
        }

        const receiptNumber = await this.generateReceivableReceiptNumber(
          tx,
          new Date(dto.paymentDate),
        );

        const payment = await tx.receivablePayment.create({
          data: {
            receiptNumber,
            saleHeaderId: alloc.saleHeaderId,
            paymentDate: new Date(dto.paymentDate),
            amount: paymentAmount.toNumber(),
            paymentMethod: dto.paymentMethod ?? null,
            operator,
          },
        });

        // Check if fully paid
        const newTotalPaid = totalPaid.plus(paymentAmount);
        const dp = new Decimal(sale.downPayment);
        const isFullyPaid = dp.plus(newTotalPaid).gte(new Decimal(sale.total));

        const saleUpdate: any = {
          totalPaid: { increment: paymentAmount.toNumber() },
        };
        if (isFullyPaid) {
          saleUpdate.settlement = 'lunas';
        }
        await tx.saleHeader.update({
          where: { id: alloc.saleHeaderId },
          data: saleUpdate,
        });

        // Recalculate AR
        await recalculateCustomerAr(tx, sale.customerId!);

        // Create kas entry (skip for deposit/giro)
        if (dto.paymentMethod !== 'deposit' && dto.paymentMethod !== 'giro') {
          let description = `Pembayaran piutang dari faktur ${sale.invoiceNumber}, kwitansi ${receiptNumber}`;
          if (dto.paymentMethod === 'transfer' && dto.bankName) {
            description += ` - ${dto.bankName}`;
          }
          await tx.cashTransaction.create({
            data: {
              transactionDate: new Date(dto.paymentDate),
              direction: 'masuk',
              amount: paymentAmount.toNumber(),
              description,
              operator,
              referenceType: 'receivable_payment',
              referenceId: payment.id,
            },
          });
        }

        results.push({
          saleHeaderId: alloc.saleHeaderId,
          invoiceNumber: sale.invoiceNumber,
          receiptNumber,
          amount: paymentAmount.toNumber(),
          isFullyPaid,
          remainingAfterPayment: outstanding.minus(paymentAmount).toNumber(),
        });
      }

      return { payments: results };
    });
  }

  // ====================================================================
  // payPayableMulti — pay multiple purchase invoices in one transaction
  // ====================================================================

  async payPayableMulti(
    dto: CreateMultiPayablePaymentDto,
    operator: string,
  ) {
    if (!dto.allocations || dto.allocations.length === 0) {
      throw new BadRequestException('Allocations tidak boleh kosong');
    }

    return this.prisma.$transaction(async (tx) => {
      const results: any[] = [];

      for (const alloc of dto.allocations) {
        const purchase = await tx.purchaseHeader.findUnique({
          where: { id: alloc.purchaseHeaderId },
          select: {
            id: true,
            invoiceNumber: true,
            total: true,
            downPayment: true,
            settlement: true,
            supplierId: true,
            payablePayments: { select: { amount: true } },
          },
        });

        if (!purchase) {
          throw new NotFoundException(
            `Faktur pembelian dengan ID ${alloc.purchaseHeaderId} tidak ditemukan`,
          );
        }

        if (purchase.settlement === 'lunas') {
          throw new BadRequestException(
            `Faktur ${purchase.invoiceNumber} sudah lunas`,
          );
        }

        const totalPaid = purchase.payablePayments.reduce(
          (sum, p) => sum.plus(new Decimal(p.amount)),
          new Decimal(0),
        );
        const outstanding = new Decimal(purchase.total)
          .minus(new Decimal(purchase.downPayment))
          .minus(totalPaid);
        const paymentAmount = new Decimal(alloc.amount);

        if (paymentAmount.gt(outstanding)) {
          throw new BadRequestException(
            `Pembayaran melebihi sisa tagihan faktur ${purchase.invoiceNumber}. Sisa: ${outstanding.toFixed(2)}, dibayar: ${paymentAmount.toFixed(2)}`,
          );
        }

        const receiptNumber = await this.generatePayableReceiptNumber(
          tx,
          new Date(dto.paymentDate),
        );

        const payment = await tx.payablePayment.create({
          data: {
            receiptNumber,
            purchaseHeaderId: alloc.purchaseHeaderId,
            paymentDate: new Date(dto.paymentDate),
            amount: paymentAmount.toNumber(),
            operator,
          },
        });

        // Check if fully paid
        const newTotalPaid = totalPaid.plus(paymentAmount);
        const dp = new Decimal(purchase.downPayment);
        const isFullyPaid = dp.plus(newTotalPaid).gte(new Decimal(purchase.total));

        if (isFullyPaid) {
          await tx.purchaseHeader.update({
            where: { id: alloc.purchaseHeaderId },
            data: { settlement: 'lunas' },
          });
        }

        // Recalculate AP
        await recalculateSupplierAp(tx, purchase.supplierId);

        // Create kas entry if opted in
        if (dto.createKasEntry === true) {
          await tx.cashTransaction.create({
            data: {
              transactionDate: new Date(dto.paymentDate),
              direction: 'keluar',
              amount: paymentAmount.toNumber(),
              description: `Pembayaran hutang ke faktur ${purchase.invoiceNumber}, kwitansi ${receiptNumber}`,
              operator,
              referenceType: 'payable_payment',
              referenceId: payment.id,
            },
          });
        }

        results.push({
          purchaseHeaderId: alloc.purchaseHeaderId,
          invoiceNumber: purchase.invoiceNumber,
          receiptNumber,
          amount: paymentAmount.toNumber(),
          isFullyPaid,
          remainingAfterPayment: outstanding.minus(paymentAmount).toNumber(),
        });
      }

      return { payments: results };
    });
  }

  // ====================================================================
  // Receipt number generators
  // ====================================================================

  private async generateReceivableReceiptNumber(
    tx: any,
    paymentDate: Date,
  ): Promise<string> {
    const dateStr = paymentDate.toISOString().slice(2, 10).replace(/-/g, '');
    const prefix = `KP-${dateStr}`;

    const last = await tx.receivablePayment.findFirst({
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

  private async generatePayableReceiptNumber(
    tx: any,
    paymentDate: Date,
  ): Promise<string> {
    const dateStr = paymentDate.toISOString().slice(2, 10).replace(/-/g, '');
    const prefix = `KH-${dateStr}`;

    const last = await tx.payablePayment.findFirst({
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
