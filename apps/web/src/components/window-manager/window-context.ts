'use client';

import { createContext, useContext, useEffect, useRef } from 'react';
import { useWindowStore } from '@/hooks/use-window-store';

/**
 * Provides the window's DOM element so that Radix UI portals
 * (Dialog, Select, Popover, DropdownMenu, Tooltip) render
 * inside the responsible window instead of document.body.
 */
export const WindowContainerContext = createContext<HTMLElement | null>(null);

export function useWindowContainer() {
  return useContext(WindowContainerContext);
}

/**
 * Provides the window's ID so child components can subscribe
 * to the store directly (bypassing React context propagation).
 */
export const WindowIdContext = createContext<string | null>(null);

export function useWindowId() {
  return useContext(WindowIdContext);
}

/**
 * Indicates whether the enclosing window is the active (focused) window.
 * Defaults to true so pages rendered outside a window context still work.
 */
export const WindowActiveContext = createContext<boolean>(true);

export function useWindowActive() {
  return useContext(WindowActiveContext);
}

/**
 * Calls `onFocus` whenever the enclosing window becomes active (false → true).
 * Skips the initial mount so it only fires on re-focus.
 *
 * Uses a direct zustand store subscription (bypasses React context propagation)
 * to ensure it fires even when the page element is memoized.
 */
export function useRefreshOnFocus(onFocus: () => void) {
  const windowId = useWindowId();
  const callbackRef = useRef(onFocus);
  callbackRef.current = onFocus;

  useEffect(() => {
    if (!windowId) return;

    // Read initial state
    let prevIsActive = useWindowStore.getState().activeWindowId === windowId;

    // Subscribe directly to the store — fires on every state change
    return useWindowStore.subscribe((state) => {
      const isActive = state.activeWindowId === windowId;
      if (isActive && !prevIsActive) {
        callbackRef.current();
      }
      prevIsActive = isActive;
    });
  }, [windowId]);
}
