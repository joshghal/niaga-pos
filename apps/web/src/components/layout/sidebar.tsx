'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ShoppingCart,
  Package,
  Users,
  Truck,
  Box,
  CreditCard,
  DollarSign,
  Warehouse,
  BarChart3,
  Settings,
  ChevronDown,
  ChevronRight,
  RotateCcw,
  Banknote,
  Receipt,
  UserCheck,
  FolderTree,
  ClipboardList,
  Search,
  type LucideIcon,
} from 'lucide-react';
import { UserRole } from '@kompres/shared';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/hooks/use-auth';
import { ScrollArea } from '@/components/ui/scroll-area';

interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  roles: UserRole[];
  children?: { label: string; href: string }[];
}

const allRoles = [UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.CASHIER, UserRole.WAREHOUSE, UserRole.SALES_REP, UserRole.VIEWER];
const adminRoles = [UserRole.SUPER_ADMIN, UserRole.ADMIN];
const warehouseRoles = [UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.WAREHOUSE];
const viewerRoles = [UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.VIEWER];

const navItems: NavItem[] = [
  {
    label: 'Penjualan',
    href: '/pos',
    icon: ShoppingCart,
    roles: [UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.CASHIER, UserRole.SALES_REP],
    children: [
      { label: 'Kasir (POS)', href: '/pos' },
      { label: 'Daftar Penjualan', href: '/sales' },
    ],
  },
  {
    label: 'Pembelian',
    href: '/purchases',
    icon: Package,
    roles: adminRoles,
    children: [
      { label: 'Daftar Pembelian', href: '/purchases' },
      { label: 'Pembelian Baru', href: '/purchases/new' },
      { label: 'Pesanan / Reorder', href: '/orders' },
    ],
  },
  {
    label: 'Master Data',
    href: '/products',
    icon: Box,
    roles: warehouseRoles,
    children: [
      { label: 'Barang', href: '/products' },
      { label: 'Pelanggan', href: '/customers' },
      { label: 'Supplier', href: '/suppliers' },
      { label: 'Salesman', href: '/salesman' },
      { label: 'Kategori', href: '/categories' },
      { label: 'Promosi', href: '/promotions' },
    ],
  },
  {
    label: 'Retur',
    href: '/returns',
    icon: RotateCcw,
    roles: adminRoles,
    children: [
      { label: 'Retur Penjualan', href: '/returns/sales' },
      { label: 'Retur Pembelian', href: '/returns/purchases' },
    ],
  },
  {
    label: 'Pembayaran',
    href: '/receivables',
    icon: CreditCard,
    roles: adminRoles,
    children: [
      { label: 'Piutang', href: '/receivables' },
      { label: 'Hutang', href: '/payables' },
      { label: 'Giro', href: '/giro' },
    ],
  },
  {
    label: 'Keuangan',
    href: '/cash',
    icon: DollarSign,
    roles: adminRoles,
    children: [
      { label: 'Kas Masuk/Keluar', href: '/cash' },
      { label: 'Biaya Operasional', href: '/expenses' },
      { label: 'Setoran Kasir', href: '/deposits/cashier' },
      { label: 'Deposit Pelanggan', href: '/deposits/customer' },
      { label: 'Komisi', href: '/commissions' },
    ],
  },
  {
    label: 'Gudang',
    href: '/inventory',
    icon: Warehouse,
    roles: warehouseRoles,
    children: [
      { label: 'Penyesuaian Stok', href: '/inventory/adjustments' },
      { label: 'Transfer Stok', href: '/inventory/transfers' },
      { label: 'Stock Opname', href: '/inventory/stock-opname' },
      { label: 'Cek Harga', href: '/price-check' },
    ],
  },
  {
    label: 'Laporan',
    href: '/reports',
    icon: BarChart3,
    roles: viewerRoles,
    children: [
      { label: 'Penjualan', href: '/reports/sales' },
      { label: 'Pembelian', href: '/reports/purchases' },
      { label: 'Retur', href: '/reports/returns' },
      { label: 'Stok', href: '/reports/stock' },
      { label: 'Keuangan', href: '/reports/finance' },
      { label: 'Laba Rugi', href: '/reports/profit-loss' },
      { label: 'Aging Piutang', href: '/reports/ar-aging' },
      { label: 'Aging Hutang', href: '/reports/ap-aging' },
      { label: 'Kartu Stok', href: '/reports/stock-card' },
      { label: 'Rangkuman Kasir', href: '/reports/cashier-summary' },
      { label: 'Faktur Batal', href: '/reports/voided-invoices' },
      { label: 'Deposit Pelanggan', href: '/reports/deposits' },
      { label: 'Penukaran Poin', href: '/reports/points-redemption' },
      { label: 'Penjualan Bulanan', href: '/reports/monthly-sales' },
      { label: 'Laporan PKP', href: '/reports/tax-pkp' },
      { label: 'Pelanggan x Produk', href: '/reports/customer-product' },
      { label: 'Transfer Stok', href: '/reports/stock-transfers' },
      { label: 'Laba Rugi Tahunan', href: '/reports/annual-profit-loss' },
    ],
  },
  {
    label: 'Pengaturan',
    href: '/settings',
    icon: Settings,
    roles: adminRoles,
    children: [
      { label: 'Umum', href: '/settings' },
      { label: 'Pengguna', href: '/settings/users' },
    ],
  },
];

export function Sidebar() {
  const pathname = usePathname();
  const user = useAuthStore((s) => s.user);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const visibleItems = navItems.filter(
    (item) => user && item.roles.includes(user.role)
  );

  const toggleExpand = (href: string) => {
    setExpanded((prev) => ({ ...prev, [href]: !prev[href] }));
  };

  const isItemActive = (item: NavItem) => {
    if (pathname === item.href) return true;
    if (item.children?.some((c) => pathname === c.href || pathname.startsWith(c.href + '/'))) return true;
    return pathname.startsWith(item.href + '/');
  };

  return (
    <aside className="flex h-screen w-56 flex-col border-r bg-card">
      <div className="flex h-14 items-center border-b px-4">
        <span className="text-lg font-bold">POS GROSIR 6.0</span>
      </div>
      <ScrollArea className="flex-1 py-2">
        <nav className="space-y-0.5 px-2">
          {visibleItems.map((item) => {
            const isActive = isItemActive(item);
            const isOpen = expanded[item.href] ?? isActive;
            const Icon = item.icon;
            const hasChildren = item.children && item.children.length > 0;

            return (
              <div key={item.href}>
                {hasChildren ? (
                  <button
                    onClick={() => toggleExpand(item.href)}
                    className={cn(
                      'flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors',
                      isActive
                        ? 'bg-primary/10 text-primary'
                        : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
                    )}
                  >
                    <Icon className="h-4 w-4" />
                    <span className="flex-1 text-left">{item.label}</span>
                    {isOpen ? (
                      <ChevronDown className="h-3 w-3" />
                    ) : (
                      <ChevronRight className="h-3 w-3" />
                    )}
                  </button>
                ) : (
                  <Link
                    href={item.href}
                    data-active={isActive}
                    className={cn(
                      'flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors',
                      isActive
                        ? 'bg-primary text-primary-foreground'
                        : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
                    )}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </Link>
                )}

                {/* Sub-items */}
                {hasChildren && isOpen && (
                  <div className="ml-4 mt-0.5 space-y-0.5 border-l pl-3">
                    {item.children!.map((child) => {
                      const childActive = pathname === child.href || pathname.startsWith(child.href + '/');
                      return (
                        <Link
                          key={child.href}
                          href={child.href}
                          className={cn(
                            'block rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                            childActive
                              ? 'bg-primary text-primary-foreground'
                              : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
                          )}
                        >
                          {child.label}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>
      </ScrollArea>
    </aside>
  );
}
