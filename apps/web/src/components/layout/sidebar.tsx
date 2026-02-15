'use client';

import { useState } from 'react';
import {
  ShoppingCart,
  Package,
  Box,
  CreditCard,
  DollarSign,
  Warehouse,
  BarChart3,
  Settings,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  RotateCcw,
  LayoutDashboard,
  type LucideIcon,
} from 'lucide-react';
import { UserRole } from '@kompres/shared';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/hooks/use-auth';
import { useWindowStore } from '@/hooks/use-window-store';
import { routeRegistry } from '@/components/window-manager/registry';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';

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
    label: 'Dashboard',
    href: '/',
    icon: LayoutDashboard,
    roles: allRoles,
  },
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
      { label: 'Kelompok Barang', href: '/categories' },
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
      { label: 'Hotkey', href: '/settings/hotkeys' },
    ],
  },
];

export function Sidebar() {
  const user = useAuthStore((s) => s.user);
  const { windows, activeWindowId, openWindow, sidebarCollapsed, toggleSidebar } = useWindowStore();
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const openWindowIds = new Set(windows.map((w) => w.route));

  const visibleItems = navItems.filter(
    (item) => user && item.roles.includes(user.role)
  );

  const toggleExpand = (href: string) => {
    setExpanded((prev) => ({ ...prev, [href]: !prev[href] }));
  };

  const handleOpenWindow = (href: string, label: string) => {
    const entry = routeRegistry[href];
    openWindow(href, entry?.title || label, entry?.defaultSize);
  };

  const hasOpenChild = (item: NavItem) =>
    item.children?.some((c) => openWindowIds.has(c.href)) || false;

  const isGroupActive = (item: NavItem) =>
    openWindowIds.has(item.href) || hasOpenChild(item);

  return (
    <TooltipProvider delayDuration={0}>
      <aside
        className={cn(
          'flex h-screen flex-col border-r bg-card transition-all duration-300',
          sidebarCollapsed ? 'w-14' : 'w-56',
        )}
      >
        {/* Header */}
        <div className="flex h-14 items-center border-b px-2">
          {!sidebarCollapsed && (
            <span className="flex-1 truncate px-2 text-lg font-bold">POS GROSIR 6.0</span>
          )}
          <button
            onClick={toggleSidebar}
            className="rounded p-1.5 text-muted-foreground hover:bg-accent hover:text-accent-foreground"
            title={sidebarCollapsed ? 'Perluas sidebar' : 'Perkecil sidebar'}
          >
            <ChevronLeft
              className={cn('h-4 w-4 transition-transform duration-300', sidebarCollapsed && 'rotate-180')}
            />
          </button>
        </div>

        <ScrollArea className="flex-1 py-2">
          <nav className={cn('space-y-0.5', sidebarCollapsed ? 'px-1' : 'px-2')}>
            {visibleItems.map((item) => {
              const groupActive = isGroupActive(item);
              const isOpen = !sidebarCollapsed && (expanded[item.href] ?? groupActive);
              const Icon = item.icon;
              const hasChildren = item.children && item.children.length > 0;

              // Collapsed mode: icon only with tooltip
              if (sidebarCollapsed) {
                return (
                  <Tooltip key={item.href}>
                    <TooltipTrigger asChild>
                      <button
                        onClick={() => {
                          if (hasChildren && item.children!.length > 0) {
                            handleOpenWindow(item.children![0].href, item.children![0].label);
                          } else {
                            handleOpenWindow(item.href, item.label);
                          }
                        }}
                        className={cn(
                          'relative flex w-full items-center justify-center rounded-md p-2.5 transition-colors',
                          groupActive
                            ? 'bg-primary/10 text-primary'
                            : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
                        )}
                      >
                        <Icon className="h-4 w-4" />
                        {groupActive && (
                          <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-primary" />
                        )}
                      </button>
                    </TooltipTrigger>
                    <TooltipContent side="right">
                      {item.label}
                    </TooltipContent>
                  </Tooltip>
                );
              }

              // Expanded mode
              return (
                <div key={item.href}>
                  {hasChildren ? (
                    <button
                      onClick={() => toggleExpand(item.href)}
                      className={cn(
                        'flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors',
                        groupActive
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
                    <button
                      onClick={() => handleOpenWindow(item.href, item.label)}
                      className={cn(
                        'flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors',
                        activeWindowId === item.href
                          ? 'bg-primary text-primary-foreground'
                          : openWindowIds.has(item.href)
                            ? 'bg-primary/10 text-primary'
                            : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
                      )}
                    >
                      <div className="relative">
                        <Icon className="h-4 w-4" />
                        {openWindowIds.has(item.href) && (
                          <span className="absolute -right-1 -top-1 h-1.5 w-1.5 rounded-full bg-primary" />
                        )}
                      </div>
                      {item.label}
                    </button>
                  )}

                  {/* Sub-items */}
                  {hasChildren && isOpen && (
                    <div className="ml-4 mt-0.5 space-y-0.5 border-l pl-3">
                      {item.children!.map((child) => {
                        const isChildActive = activeWindowId === child.href;
                        const isChildOpen = openWindowIds.has(child.href);
                        return (
                          <button
                            key={child.href}
                            onClick={() => handleOpenWindow(child.href, child.label)}
                            className={cn(
                              'flex w-full items-center gap-2 rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                              isChildActive
                                ? 'bg-primary text-primary-foreground'
                                : isChildOpen
                                  ? 'bg-primary/10 text-primary'
                                  : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
                            )}
                          >
                            <span className="flex-1 text-left">{child.label}</span>
                            {isChildOpen && !isChildActive && (
                              <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                            )}
                          </button>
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
    </TooltipProvider>
  );
}
