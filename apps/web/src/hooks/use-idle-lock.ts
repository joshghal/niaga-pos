'use client';

import { useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/hooks/use-auth';

/**
 * Tracks user activity and redirects to login after idle timeout.
 * VB6: Auto-locks after configurable idle period.
 */
export function useIdleLock(timeoutMinutes: number = 15) {
  const router = useRouter();
  const logout = useAuthStore((s) => s.logout);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  const handleActivity = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }
    timerRef.current = setTimeout(() => {
      logout();
      router.push('/login?reason=idle');
    }, timeoutMinutes * 60 * 1000);
  }, [timeoutMinutes, logout, router]);

  useEffect(() => {
    const events = ['mousedown', 'mousemove', 'keydown', 'scroll', 'touchstart'];

    // Start the timer
    handleActivity();

    // Reset timer on activity
    for (const event of events) {
      window.addEventListener(event, handleActivity, { passive: true });
    }

    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
      for (const event of events) {
        window.removeEventListener(event, handleActivity);
      }
    };
  }, [handleActivity]);
}
