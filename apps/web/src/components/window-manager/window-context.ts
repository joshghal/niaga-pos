'use client';

import { createContext, useContext } from 'react';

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
 * Indicates whether the enclosing window is the active (focused) window.
 * Defaults to true so pages rendered outside a window context still work.
 */
export const WindowActiveContext = createContext<boolean>(true);

export function useWindowActive() {
  return useContext(WindowActiveContext);
}
