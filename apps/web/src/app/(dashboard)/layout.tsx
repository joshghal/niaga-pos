'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore, useAuthHydrated } from '@/hooks/use-auth';
import { useIdleTimer } from '@/hooks/use-idle-timer';
import { useIdleLock } from '@/hooks/use-idle-lock';
import { authService } from '@/services/auth.service';
import { Sidebar } from '@/components/layout/sidebar';
import { Header } from '@/components/layout/header';
import { StatusBar } from '@/components/layout/status-bar';
import { LockScreen } from '@/components/layout/lock-screen';
import { WindowCanvas } from '@/components/window-manager/canvas';

const IDLE_TIMEOUT = 5 * 60 * 1000; // 5 minutes

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const hydrated = useAuthHydrated();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const user = useAuthStore((s) => s.user);
  const [locked, setLocked] = useState(false);
  const [lockError, setLockError] = useState<string | undefined>();

  useEffect(() => {
    if (hydrated && !isAuthenticated) {
      router.replace('/login');
    }
  }, [hydrated, isAuthenticated, router]);

  useIdleTimer({
    timeout: IDLE_TIMEOUT,
    onIdle: () => setLocked(true),
  });

  // P1-21: Idle session lock with configurable timeout (15 minutes default)
  useIdleLock(15);

  const handleUnlock = async (password: string) => {
    setLockError(undefined);
    try {
      const result = await authService.login({ uid: user?.uid || '', password });
      // Store fresh tokens from re-authentication
      useAuthStore.getState().setAuth({
        user: result.user,
        accessToken: result.accessToken,
        refreshToken: result.refreshToken,
      });
      setLocked(false);
    } catch {
      setLockError('Password salah');
    }
  };

  if (!hydrated || !isAuthenticated) {
    return null;
  }

  return (
    <>
      <div className="flex h-screen">
        <Sidebar />
        <div className="flex flex-1 flex-col overflow-hidden">
          <Header />
          <main className="flex flex-1 overflow-hidden">
            <WindowCanvas />
          </main>
          <StatusBar />
        </div>
      </div>
      {locked && (
        <LockScreen
          uid={user?.uid || ''}
          onUnlock={handleUnlock}
          error={lockError}
        />
      )}
    </>
  );
}
