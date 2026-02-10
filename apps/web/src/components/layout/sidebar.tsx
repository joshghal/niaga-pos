'use client';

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
}

const navItems: NavItem[] = [
  {
    label: 'Penjualan',
    href: '/pos',
    icon: ShoppingCart,
    roles: [UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.CASHIER, UserRole.SALES_REP],
  },
  {
    label: 'Pembelian',
    href: '/purchases',
    icon: Package,
    roles: [UserRole.SUPER_ADMIN, UserRole.ADMIN],
  },
  {
    label: 'Pelanggan',
    href: '/customers',
    icon: Users,
    roles: [UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.CASHIER, UserRole.SALES_REP],
  },
  {
    label: 'Supplier',
    href: '/suppliers',
    icon: Truck,
    roles: [UserRole.SUPER_ADMIN, UserRole.ADMIN],
  },
  {
    label: 'Barang',
    href: '/products',
    icon: Box,
    roles: [UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.WAREHOUSE],
  },
  {
    label: 'Pembayaran',
    href: '/payments',
    icon: CreditCard,
    roles: [UserRole.SUPER_ADMIN, UserRole.ADMIN],
  },
  {
    label: 'Keuangan',
    href: '/finance',
    icon: DollarSign,
    roles: [UserRole.SUPER_ADMIN, UserRole.ADMIN],
  },
  {
    label: 'Gudang',
    href: '/inventory',
    icon: Warehouse,
    roles: [UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.WAREHOUSE],
  },
  {
    label: 'Laporan',
    href: '/reports',
    icon: BarChart3,
    roles: [UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.VIEWER],
  },
  {
    label: 'Pengaturan',
    href: '/settings',
    icon: Settings,
    roles: [UserRole.SUPER_ADMIN, UserRole.ADMIN],
  },
];

export function Sidebar() {
  const pathname = usePathname();
  const user = useAuthStore((s) => s.user);

  const visibleItems = navItems.filter(
    (item) => user && item.roles.includes(user.role)
  );

  return (
    <aside className="flex h-screen w-56 flex-col border-r bg-card">
      <div className="flex h-14 items-center border-b px-4">
        <span className="text-lg font-bold">POS GROSIR 6.0</span>
      </div>
      <ScrollArea className="flex-1 py-2">
        <nav className="space-y-1 px-2">
          {visibleItems.map((item) => {
            const isActive = pathname === item.href || pathname.startsWith(item.href + '/');
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                data-active={isActive}
                className={cn(
                  'flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'
                )}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </ScrollArea>
    </aside>
  );
}
