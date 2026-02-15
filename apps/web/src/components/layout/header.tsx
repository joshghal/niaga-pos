'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { LogOut, KeyRound, Sun, Moon } from 'lucide-react';
import { useAuthStore } from '@/hooks/use-auth';
import { authService } from '@/services/auth.service';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ChangePasswordDialog } from '@/components/shared/change-password-dialog';
import { getTheme, toggleTheme, type Theme } from '@/lib/theme';

const roleLabels: Record<string, string> = {
  super_admin: 'Super Admin',
  admin: 'Admin',
  cashier: 'Kasir',
  warehouse: 'Gudang',
  sales_rep: 'Sales',
  viewer: 'Viewer',
};

export function Header() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const accessToken = useAuthStore((s) => s.accessToken);
  const logout = useAuthStore((s) => s.logout);
  const [pwDialogOpen, setPwDialogOpen] = useState(false);
  const [theme, setThemeState] = useState<Theme>('light');

  useEffect(() => {
    setThemeState(getTheme());
  }, []);

  const handleToggleTheme = () => {
    const next = toggleTheme();
    setThemeState(next);
  };

  const handleLogout = async () => {
    try {
      if (accessToken) await authService.logout(accessToken);
    } catch {
      // Ignore server-side logout errors — clear local state anyway
    }
    logout();
    router.replace('/login');
  };

  return (
    <header className="flex h-14 items-center justify-between border-b bg-card px-4">
      <div />
      <div className="flex items-center gap-3">
        {user && (
          <>
            <span className="text-sm font-medium">{user.fullName}</span>
            <Badge variant="secondary">
              {roleLabels[user.role] || user.role}
            </Badge>
          </>
        )}
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          onClick={handleToggleTheme}
          aria-label={theme === 'light' ? 'Mode gelap' : 'Mode terang'}
        >
          {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
        </Button>
        <Button variant="ghost" size="sm" onClick={() => setPwDialogOpen(true)} aria-label="Ubah Password">
          <KeyRound className="mr-1 h-4 w-4" />
          Ubah Password
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={handleLogout}
          aria-label="Keluar"
        >
          <LogOut className="mr-1 h-4 w-4" />
          Keluar
        </Button>
      </div>
      <ChangePasswordDialog open={pwDialogOpen} onOpenChange={setPwDialogOpen} />
    </header>
  );
}
