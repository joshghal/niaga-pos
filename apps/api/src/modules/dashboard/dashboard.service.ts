import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { UserRole } from '@prisma/client';

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async getDashboard(userRole: UserRole) {
    const today = new Date().toISOString().slice(0, 10) + 'T00:00:00.000Z';
    const todayDate = new Date(today);
    const nextWeek = new Date(todayDate);
    nextWeek.setDate(nextWeek.getDate() + 7);

    const [
      salesToday,
      purchasesToday,
      receivables,
      payables,
      lowStockProducts,
      giroDueSoon,
      overdueGiros,
      recentSales,
    ] = await Promise.all([
      this.getSalesToday(todayDate, userRole),
      this.getPurchasesToday(todayDate),
      this.getReceivables(todayDate),
      this.getPayables(todayDate),
      this.getLowStockProducts(),
      this.getGiroDueSoon(todayDate, nextWeek),
      this.getOverdueGiros(todayDate),
      this.getRecentSales(),
    ]);

    return {
      salesToday,
      purchasesToday,
      receivables,
      payables,
      lowStockProducts,
      giroDueSoon,
      overdueGiros,
      recentSales,
    };
  }

  private async getSalesToday(todayDate: Date, userRole: UserRole) {
    const sales = await this.prisma.saleHeader.findMany({
      where: { saleDate: todayDate },
      include: {
        details: userRole === UserRole.super_admin || userRole === UserRole.admin
          ? { select: { costPrice: true, sellPrice: true, quantity: true } }
          : false,
      },
    });

    const count = sales.length;
    const total = sales.reduce((sum, s) => sum + Number(s.total), 0);

    const result: { count: number; total: number; profit?: number } = { count, total };

    if (userRole === UserRole.super_admin || userRole === UserRole.admin) {
      let profit = 0;
      for (const sale of sales) {
        if (sale.details && Array.isArray(sale.details)) {
          for (const d of sale.details) {
            profit += (Number(d.sellPrice) - Number(d.costPrice)) * Number(d.quantity);
          }
        }
      }
      result.profit = Math.round(profit * 100) / 100;
    }

    return result;
  }

  private async getPurchasesToday(todayDate: Date) {
    const purchases = await this.prisma.purchaseHeader.findMany({
      where: { purchaseDate: todayDate },
      select: { total: true },
    });

    return {
      count: purchases.length,
      total: purchases.reduce((sum, p) => sum + Number(p.total), 0),
    };
  }

  private async getReceivables(todayDate: Date) {
    const receivables = await this.prisma.saleHeader.findMany({
      where: {
        paymentType: 'kredit',
        settlement: 'belum_lunas',
      },
      select: { total: true, totalPaid: true, dueDate: true },
    });

    const totalOutstanding = receivables.reduce(
      (sum, r) => sum + (Number(r.total) - Number(r.totalPaid)),
      0,
    );

    const overdueCount = receivables.filter(
      (r) => r.dueDate && new Date(r.dueDate) < todayDate,
    ).length;

    return { totalOutstanding, overdueCount };
  }

  private async getPayables(todayDate: Date) {
    const payables = await this.prisma.purchaseHeader.findMany({
      where: {
        purchaseType: 'kredit',
        settlement: 'belum_lunas',
      },
      select: { total: true, downPayment: true, dueDate: true },
    });

    const totalOutstanding = payables.reduce(
      (sum, p) => sum + (Number(p.total) - Number(p.downPayment)),
      0,
    );

    const overdueCount = payables.filter(
      (p) => p.dueDate && new Date(p.dueDate) < todayDate,
    ).length;

    return { totalOutstanding, overdueCount };
  }

  private async getLowStockProducts() {
    const products = await this.prisma.product.findMany({
      where: {
        minStock: { gt: 0 },
        isActive: true,
      },
      select: {
        id: true,
        code: true,
        name: true,
        stockActual: true,
        minStock: true,
      },
      orderBy: { stockActual: 'asc' },
      take: 10,
    });

    // Filter in JS because Prisma can't easily do stockActual < minStock in a WHERE clause
    return products
      .filter((p) => Number(p.stockActual) < Number(p.minStock))
      .map((p) => ({
        id: p.id,
        code: p.code,
        name: p.name,
        stockActual: Number(p.stockActual),
        minStock: Number(p.minStock),
      }));
  }

  private async getGiroDueSoon(todayDate: Date, nextWeek: Date) {
    const giros = await this.prisma.receivableGiro.findMany({
      where: {
        status: 'belum_cair',
        dueDate: {
          gte: todayDate,
          lte: nextWeek,
        },
      },
      select: {
        id: true,
        giroNumber: true,
        amount: true,
        dueDate: true,
        customer: { select: { name: true } },
      },
      orderBy: { dueDate: 'asc' },
    });

    return giros.map((g) => ({
      id: g.id,
      giroNumber: g.giroNumber,
      amount: Number(g.amount),
      dueDate: g.dueDate,
      customerName: g.customer.name,
    }));
  }

  private async getOverdueGiros(todayDate: Date) {
    const giros = await this.prisma.receivableGiro.findMany({
      where: {
        status: 'belum_cair',
        dueDate: { lt: todayDate },
      },
      select: {
        id: true,
        giroNumber: true,
        amount: true,
        dueDate: true,
        customer: { select: { name: true } },
      },
      orderBy: { dueDate: 'asc' },
      take: 10,
    });

    return giros.map((g) => ({
      id: g.id,
      giroNumber: g.giroNumber,
      amount: Number(g.amount),
      dueDate: g.dueDate,
      customerName: g.customer.name,
    }));
  }

  private async getRecentSales() {
    const sales = await this.prisma.saleHeader.findMany({
      orderBy: [{ saleDate: 'desc' }, { createdAt: 'desc' }],
      take: 5,
      select: {
        id: true,
        invoiceNumber: true,
        saleDate: true,
        total: true,
        customer: { select: { name: true } },
      },
    });

    return sales.map((s) => ({
      id: s.id,
      invoiceNumber: s.invoiceNumber,
      date: s.saleDate,
      total: Number(s.total),
      customerName: s.customer?.name || null,
    }));
  }
}
