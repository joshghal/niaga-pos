'use client';

import { useEffect, useState } from 'react';
import { useAuthStore } from '@/hooks/use-auth';
import { apiClient } from '@/lib/api-client';

export function StatusBar() {
  const accessToken = useAuthStore((s) => s.accessToken);
  const [giroDueCount, setGiroDueCount] = useState(0);

  useEffect(() => {
    if (!accessToken) return;

    apiClient
      .get<{ data: unknown[]; count: number }>('/payments/giros/due-today', { token: accessToken })
      .then((res) => {
        setGiroDueCount(res.count);
      })
      .catch(() => {
        // Silently ignore — giro alert is non-critical
      });
  }, [accessToken]);

  return (
    <footer className="flex h-8 items-center justify-between border-t bg-muted px-4 text-xs text-muted-foreground">
      <div className="flex items-center gap-2">
        <span>POS Grosir 6.0 — Centraldata Software</span>
        {giroDueCount > 0 && (
          <span className="inline-flex items-center justify-center rounded-full bg-destructive px-2 py-0.5 text-[10px] font-bold text-destructive-foreground">
            {giroDueCount}
          </span>
        )}
      </div>
      <span>{new Date().getFullYear()}</span>
    </footer>
  );
}
