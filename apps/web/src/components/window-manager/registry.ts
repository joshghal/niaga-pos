import { lazy, type ComponentType } from 'react';

export interface RouteEntry {
  component: React.LazyExoticComponent<ComponentType>;
  title: string;
  defaultSize: { width: number; height: number };
}

const r = (
  importFn: () => Promise<{ default: ComponentType }>,
  title: string,
  width = 900,
  height = 600,
): RouteEntry => ({
  component: lazy(importFn),
  title,
  defaultSize: { width, height },
});

export const routeRegistry: Record<string, RouteEntry> = {
  // Dashboard
  '/': r(() => import('@/app/(dashboard)/page'), 'Dashboard', 1100, 600),

  // Penjualan
  '/pos': r(() => import('@/app/(dashboard)/pos/page'), 'Kasir (POS)', 1200, 650),
  '/sales': r(() => import('@/app/(dashboard)/sales/page'), 'Daftar Penjualan', 1000, 550),

  // Pembelian
  '/purchases': r(() => import('@/app/(dashboard)/purchases/page'), 'Daftar Pembelian', 1000, 550),
  '/purchases/new': r(() => import('@/app/(dashboard)/purchases/new/page'), 'Pembelian Baru', 1200, 650),
  '/orders': r(() => import('@/app/(dashboard)/orders/page'), 'Pesanan / Reorder', 1000, 550),

  // Master Data
  '/products': r(() => import('@/app/(dashboard)/products/page'), 'Data Barang', 1100, 600),
  '/customers': r(() => import('@/app/(dashboard)/customers/page'), 'Pelanggan', 1000, 550),
  '/suppliers': r(() => import('@/app/(dashboard)/suppliers/page'), 'Supplier', 1000, 550),
  '/salesman': r(() => import('@/app/(dashboard)/salesman/page'), 'Salesman', 900, 480),
  '/categories': r(() => import('@/app/(dashboard)/categories/page'), 'Kelompok Barang', 900, 480),
  '/promotions': r(() => import('@/app/(dashboard)/promotions/page'), 'Promosi', 1000, 550),

  // Retur
  '/returns/sales': r(() => import('@/app/(dashboard)/returns/sales/page'), 'Retur Penjualan', 1000, 550),
  '/returns/purchases': r(() => import('@/app/(dashboard)/returns/purchases/page'), 'Retur Pembelian', 1000, 550),

  // Pembayaran
  '/receivables': r(() => import('@/app/(dashboard)/receivables/page'), 'Piutang', 1000, 550),
  '/payables': r(() => import('@/app/(dashboard)/payables/page'), 'Hutang', 1000, 550),
  '/giro': r(() => import('@/app/(dashboard)/giro/page'), 'Giro', 1000, 550),

  // Keuangan
  '/cash': r(() => import('@/app/(dashboard)/cash/page'), 'Kas Masuk/Keluar', 1000, 550),
  '/expenses': r(() => import('@/app/(dashboard)/expenses/page'), 'Biaya Operasional', 900, 480),
  '/deposits/cashier': r(() => import('@/app/(dashboard)/deposits/cashier/page'), 'Setoran Kasir', 900, 480),
  '/deposits/customer': r(() => import('@/app/(dashboard)/deposits/customer/page'), 'Deposit Pelanggan', 900, 480),
  '/commissions': r(() => import('@/app/(dashboard)/commissions/page'), 'Komisi', 900, 480),

  // Gudang
  '/inventory/adjustments': r(() => import('@/app/(dashboard)/inventory/adjustments/page'), 'Penyesuaian Stok', 1000, 550),
  '/inventory/transfers': r(() => import('@/app/(dashboard)/inventory/transfers/page'), 'Transfer Stok', 1000, 550),
  '/inventory/stock-opname': r(() => import('@/app/(dashboard)/inventory/stock-opname/page'), 'Stock Opname', 1000, 550),
  '/price-check': r(() => import('@/app/(dashboard)/price-check/page'), 'Cek Harga', 800, 400),
  '/calculator': r(() => import('@/app/(dashboard)/calculator/page'), 'Kalkulator', 320, 480),

  // Laporan
  '/reports/sales': r(() => import('@/app/(dashboard)/reports/sales/page'), 'Laporan Penjualan', 1000, 550),
  '/reports/purchases': r(() => import('@/app/(dashboard)/reports/purchases/page'), 'Laporan Pembelian', 1000, 550),
  '/reports/returns': r(() => import('@/app/(dashboard)/reports/returns/page'), 'Laporan Retur', 1000, 550),
  '/reports/stock': r(() => import('@/app/(dashboard)/reports/stock/page'), 'Laporan Stok', 1000, 550),
  '/reports/finance': r(() => import('@/app/(dashboard)/reports/finance/page'), 'Laporan Keuangan', 1000, 550),
  '/reports/profit-loss': r(() => import('@/app/(dashboard)/reports/profit-loss/page'), 'Laba Rugi', 1000, 550),
  '/reports/ar-aging': r(() => import('@/app/(dashboard)/reports/ar-aging/page'), 'Aging Piutang', 1000, 550),
  '/reports/ap-aging': r(() => import('@/app/(dashboard)/reports/ap-aging/page'), 'Aging Hutang', 1000, 550),
  '/reports/stock-card': r(() => import('@/app/(dashboard)/reports/stock-card/page'), 'Kartu Stok', 1000, 550),
  '/reports/cashier-summary': r(() => import('@/app/(dashboard)/reports/cashier-summary/page'), 'Rangkuman Kasir', 1000, 550),
  '/reports/voided-invoices': r(() => import('@/app/(dashboard)/reports/voided-invoices/page'), 'Faktur Batal', 900, 480),
  '/reports/deposits': r(() => import('@/app/(dashboard)/reports/deposits/page'), 'Laporan Deposit', 900, 480),
  '/reports/points-redemption': r(() => import('@/app/(dashboard)/reports/points-redemption/page'), 'Penukaran Poin', 900, 480),
  '/reports/monthly-sales': r(() => import('@/app/(dashboard)/reports/monthly-sales/page'), 'Penjualan Bulanan', 1000, 550),
  '/reports/tax-pkp': r(() => import('@/app/(dashboard)/reports/tax-pkp/page'), 'Laporan PKP', 1000, 550),
  '/reports/customer-product': r(() => import('@/app/(dashboard)/reports/customer-product/page'), 'Pelanggan x Produk', 1000, 550),
  '/reports/stock-transfers': r(() => import('@/app/(dashboard)/reports/stock-transfers/page'), 'Transfer Stok', 1000, 550),
  '/reports/annual-profit-loss': r(() => import('@/app/(dashboard)/reports/annual-profit-loss/page'), 'Laba Rugi Tahunan', 1000, 550),

  // Pengaturan
  '/settings': r(() => import('@/app/(dashboard)/settings/page'), 'Pengaturan Umum', 900, 480),
  '/settings/users': r(() => import('@/app/(dashboard)/settings/users/page'), 'Pengguna', 1000, 550),
  '/settings/hotkeys': r(() => import('@/app/(dashboard)/settings/hotkeys/page'), 'Pengaturan Hotkey', 700, 400),
};
