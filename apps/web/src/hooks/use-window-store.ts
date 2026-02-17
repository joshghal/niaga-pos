'use client';

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { toast } from 'sonner';

/** Debounced localStorage — avoids synchronous JSON.stringify + setItem on every store update */
let _persistTimer: ReturnType<typeof setTimeout>;
const debouncedStorage = createJSONStorage(() => ({
  getItem: (name: string) => localStorage.getItem(name),
  setItem: (name: string, value: string) => {
    clearTimeout(_persistTimer);
    _persistTimer = setTimeout(() => localStorage.setItem(name, value), 1000);
  },
  removeItem: (name: string) => localStorage.removeItem(name),
}));

export interface WindowDef {
  id: string;
  route: string;
  title: string;
  pinned: boolean;
  minimized: boolean;
  maximized: boolean;
  position: { x: number; y: number };
  size: { width: number; height: number };
  preMaxPosition?: { x: number; y: number };
  preMaxSize?: { width: number; height: number };
  zIndex: number;
  lastVisited: number;
}

interface WindowState {
  windows: WindowDef[];
  activeWindowId: string | null;
  sidebarCollapsed: boolean;
  maxWindows: number;
  nextZIndex: number;
}

interface WindowActions {
  openWindow: (route: string, title: string, defaultSize?: { width: number; height: number }) => void;
  closeWindow: (id: string) => void;
  focusWindow: (id: string) => void;
  togglePin: (id: string) => void;
  minimizeWindow: (id: string) => void;
  restoreWindow: (id: string) => void;
  maximizeWindow: (id: string) => void;
  moveWindow: (id: string, position: { x: number; y: number }) => void;
  toggleSidebar: () => void;
}

const MAX_WINDOWS = 5;
const CASCADE_OFFSET = 30;

export const useWindowStore = create<WindowState & WindowActions>()(
  persist(
    (set, get) => ({
      windows: [],
      activeWindowId: null,
      sidebarCollapsed: false,
      maxWindows: MAX_WINDOWS,
      nextZIndex: 1000,

      openWindow: (route, title, defaultSize) => {
        const state = get();

        // Dedup: if window already exists, focus it
        const existing = state.windows.find((w) => w.route === route);
        if (existing) {
          get().focusWindow(existing.id);
          if (existing.minimized) {
            get().restoreWindow(existing.id);
          }
          return;
        }

        // LRU eviction if at max
        if (state.windows.length >= MAX_WINDOWS) {
          const unpinned = state.windows
            .filter((w) => !w.pinned)
            .sort((a, b) => a.lastVisited - b.lastVisited);

          if (unpinned.length === 0) {
            toast.error('Semua window di-pin. Tutup atau unpin salah satu window terlebih dahulu.');
            return;
          }

          // Close the least recently visited unpinned window
          set((s) => ({
            windows: s.windows.filter((w) => w.id !== unpinned[0].id),
          }));
        }

        const currentState = get();
        const cascadeIndex = currentState.windows.length;
        const newZ = currentState.nextZIndex;

        const newWindow: WindowDef = {
          id: route,
          route,
          title,
          pinned: false,
          minimized: false,
          maximized: false,
          position: {
            x: 40 + (cascadeIndex % 8) * CASCADE_OFFSET,
            y: 20 + (cascadeIndex % 8) * CASCADE_OFFSET,
          },
          size: defaultSize || { width: 900, height: 600 },
          zIndex: newZ,
          lastVisited: Date.now(),
        };

        set({
          windows: [...currentState.windows, newWindow],
          activeWindowId: route,
          nextZIndex: newZ + 1,
        });
      },

      closeWindow: (id) => {
        set((s) => {
          const remaining = s.windows.filter((w) => w.id !== id);
          const newActive = s.activeWindowId === id
            ? (remaining.length > 0
              ? remaining.reduce((a, b) => (a.zIndex > b.zIndex ? a : b)).id
              : null)
            : s.activeWindowId;
          return { windows: remaining, activeWindowId: newActive };
        });
      },

      focusWindow: (id) => {
        set((s) => {
          const newZ = s.nextZIndex;
          return {
            windows: s.windows.map((w) =>
              w.id === id
                ? { ...w, zIndex: newZ, lastVisited: Date.now(), minimized: false }
                : w
            ),
            activeWindowId: id,
            nextZIndex: newZ + 1,
          };
        });
      },

      togglePin: (id) => {
        set((s) => ({
          windows: s.windows.map((w) =>
            w.id === id ? { ...w, pinned: !w.pinned } : w
          ),
        }));
      },

      minimizeWindow: (id) => {
        set((s) => {
          const remaining = s.windows.map((w) =>
            w.id === id ? { ...w, minimized: true } : w
          );
          const visible = remaining.filter((w) => !w.minimized);
          const newActive = s.activeWindowId === id
            ? (visible.length > 0
              ? visible.reduce((a, b) => (a.zIndex > b.zIndex ? a : b)).id
              : null)
            : s.activeWindowId;
          return { windows: remaining, activeWindowId: newActive };
        });
      },

      restoreWindow: (id) => {
        get().focusWindow(id);
      },

      maximizeWindow: (id) => {
        set((s) => {
          const target = s.windows.find((w) => w.id === id);
          if (!target) return s;

          if (target.maximized) {
            // Restore from maximized
            return {
              windows: s.windows.map((w) =>
                w.id === id
                  ? {
                      ...w,
                      maximized: false,
                      position: w.preMaxPosition || w.position,
                      size: w.preMaxSize || w.size,
                      preMaxPosition: undefined,
                      preMaxSize: undefined,
                    }
                  : w
              ),
            };
          }

          // Maximize target, minimize any other maximized window
          const newZ = s.nextZIndex;
          return {
            windows: s.windows.map((w) => {
              if (w.id === id) {
                return {
                  ...w,
                  maximized: true,
                  minimized: false,
                  preMaxPosition: w.position,
                  preMaxSize: w.size,
                  zIndex: newZ,
                  lastVisited: Date.now(),
                };
              }
              if (w.maximized) {
                return {
                  ...w,
                  maximized: false,
                  minimized: true,
                  position: w.preMaxPosition || w.position,
                  size: w.preMaxSize || w.size,
                  preMaxPosition: undefined,
                  preMaxSize: undefined,
                };
              }
              return w;
            }),
            activeWindowId: id,
            nextZIndex: newZ + 1,
          };
        });
      },

      moveWindow: (id, position) => {
        set((s) => ({
          windows: s.windows.map((w) =>
            w.id === id ? { ...w, position } : w
          ),
        }));
      },

      toggleSidebar: () => {
        set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed }));
      },
    }),
    {
      name: 'window-store',
      storage: debouncedStorage,
      partialize: (state) => ({
        windows: state.windows,
        activeWindowId: state.activeWindowId,
        sidebarCollapsed: state.sidebarCollapsed,
        nextZIndex: state.nextZIndex,
      }),
    },
  ),
);
