'use client';

import { memo, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X, Minus, Pin, PinOff, Maximize2, Minimize2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useWindowStore } from '@/hooks/use-window-store';
import { routeRegistry } from './registry';
import { WindowContainerContext, WindowActiveContext, WindowIdContext } from './window-context';

interface WindowProps {
  id: string;
  canvasBounds: { width: number; height: number };
}

/**
 * Each Window reads its OWN data from the store via selectors.
 * This means:
 * - Moving window A does NOT re-render windows B, C, D
 * - Focusing window B only re-renders B (isActive true→true is same) and the previously active window
 * - Canvas never re-renders for position/focus changes, only for add/remove/minimize
 */
export const Window = memo(function Window({ id, canvasBounds }: WindowProps) {
  // Read own data — only re-renders when THIS window's data changes (reference equality)
  const win = useWindowStore((s) => s.windows.find((w) => w.id === id));
  // Derived boolean — only re-renders when this specific window's active state flips
  const isActive = useWindowStore((s) => s.activeWindowId === id);

  const closeWindow = useWindowStore((s) => s.closeWindow);
  const focusWindow = useWindowStore((s) => s.focusWindow);
  const togglePin = useWindowStore((s) => s.togglePin);
  const minimizeWindow = useWindowStore((s) => s.minimizeWindow);
  const maximizeWindow = useWindowStore((s) => s.maximizeWindow);
  const moveWindow = useWindowStore((s) => s.moveWindow);

  const [containerEl, setContainerEl] = useState<HTMLDivElement | null>(null);
  const dragRef = useRef<{ startX: number; startY: number; startPosX: number; startPosY: number } | null>(null);
  const rafRef = useRef<number>(0);

  // Esc closes this window (deferred so CRUDToolbar / Radix can preventDefault first)
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const handler = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      t = setTimeout(() => {
        if (e.defaultPrevented) return;
        if (useWindowStore.getState().activeWindowId !== id) return;
        closeWindow(id);
      }, 0);
    };
    window.addEventListener('keydown', handler);
    return () => { window.removeEventListener('keydown', handler); clearTimeout(t); };
  }, [id, closeWindow]);

  // Clamp position so at least 100px visible
  const clampPosition = useCallback(
    (x: number, y: number) => ({
      x: Math.max(-(win?.size.width ?? 900) + 100, Math.min(x, canvasBounds.width - 100)),
      y: Math.max(0, Math.min(y, canvasBounds.height - 60)),
    }),
    [win?.size.width, canvasBounds.width, canvasBounds.height],
  );

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      if (!win) return;
      e.preventDefault();
      focusWindow(id);

      const el = containerEl;
      if (!el) return;

      dragRef.current = {
        startX: e.clientX,
        startY: e.clientY,
        startPosX: win.position.x,
        startPosY: win.position.y,
      };

      el.style.willChange = 'transform';
      let lastPos = { x: win.position.x, y: win.position.y };

      const handleMouseMove = (ev: MouseEvent) => {
        if (!dragRef.current) return;
        if (rafRef.current) cancelAnimationFrame(rafRef.current);

        rafRef.current = requestAnimationFrame(() => {
          if (!dragRef.current) return;
          const dx = ev.clientX - dragRef.current.startX;
          const dy = ev.clientY - dragRef.current.startY;
          const newPos = clampPosition(
            dragRef.current.startPosX + dx,
            dragRef.current.startPosY + dy,
          );
          el.style.transform = `translate(${newPos.x}px, ${newPos.y}px)`;
          lastPos = newPos;
        });
      };

      const handleMouseUp = () => {
        if (rafRef.current) cancelAnimationFrame(rafRef.current);
        dragRef.current = null;
        el.style.willChange = '';
        moveWindow(id, lastPos);
        document.removeEventListener('mousemove', handleMouseMove);
        document.removeEventListener('mouseup', handleMouseUp);
      };

      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
    },
    [id, win?.position.x, win?.position.y, containerEl, focusWindow, moveWindow, clampPosition],
  );

  const handleMaximize = useCallback(() => {
    maximizeWindow(id);
  }, [id, maximizeWindow]);

  const entry = routeRegistry[win?.route ?? ''];

  // Memoize page content — won't re-render when window frame updates (focus, position, etc.)
  const pageContent = useMemo(() => {
    if (!entry) return null;
    const PageComponent = entry.component;
    return <PageComponent />;
  }, [entry]);

  if (!win || !entry) return null;

  // CSS transform for GPU-accelerated positioning
  const style: React.CSSProperties = win.maximized
    ? {
        position: 'absolute',
        transform: 'translate(0px, 0px)',
        width: canvasBounds.width,
        height: canvasBounds.height - 40,
        zIndex: win.zIndex,
      }
    : {
        position: 'absolute',
        transform: `translate(${win.position.x}px, ${win.position.y}px)`,
        width: win.size.width,
        height: win.size.height,
        zIndex: win.zIndex,
      };

  return (
    <div
      ref={setContainerEl}
      style={style}
      className={cn(
        'flex flex-col overflow-hidden rounded-lg border bg-background',
        isActive ? 'shadow-xl ring-1 ring-primary/20' : 'shadow-md',
      )}
      onMouseDown={() => {
        if (!isActive) focusWindow(id);
      }}
    >
      <WindowIdContext.Provider value={id}>
      <WindowActiveContext.Provider value={isActive}>
      <WindowContainerContext.Provider value={containerEl}>
      {/* Title Bar */}
      <div
        className={cn(
          'flex h-10 flex-shrink-0 cursor-grab items-center justify-between px-3 select-none active:cursor-grabbing',
          isActive ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground',
        )}
        onMouseDown={handleMouseDown}
        onDoubleClick={handleMaximize}
      >
        <div className="flex items-center gap-2 overflow-hidden">
          {win.pinned && <Pin className="h-3 w-3 flex-shrink-0" />}
          <span className="truncate text-sm font-medium">{win.title}</span>
        </div>

        <div className="flex items-center gap-0.5">
          {/* Pin */}
          <button
            className={cn(
              'rounded p-1 transition-colors',
              isActive ? 'hover:bg-primary-foreground/20' : 'hover:bg-accent',
            )}
            onClick={(e) => {
              e.stopPropagation();
              togglePin(id);
            }}
            title={win.pinned ? 'Unpin' : 'Pin'}
          >
            {win.pinned ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
          </button>

          {/* Maximize */}
          <button
            className={cn(
              'rounded p-1 transition-colors',
              isActive ? 'hover:bg-primary-foreground/20' : 'hover:bg-accent',
            )}
            onClick={(e) => {
              e.stopPropagation();
              handleMaximize();
            }}
            title={win.maximized ? 'Kembalikan' : 'Perbesar'}
          >
            {win.maximized ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </button>

          {/* Minimize */}
          <button
            className={cn(
              'rounded p-1 transition-colors',
              isActive ? 'hover:bg-primary-foreground/20' : 'hover:bg-accent',
            )}
            onClick={(e) => {
              e.stopPropagation();
              minimizeWindow(id);
            }}
            title="Perkecil"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>

          {/* Close */}
          <button
            className={cn(
              'rounded p-1 transition-colors',
              isActive ? 'hover:bg-red-500/80 hover:text-white' : 'hover:bg-red-100 hover:text-red-600',
            )}
            onClick={(e) => {
              e.stopPropagation();
              closeWindow(id);
            }}
            title="Tutup"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Content — CSS containment prevents internal layout changes from causing external reflows */}
      <div className="flex-1 overflow-auto p-4" style={{ contain: 'layout style paint' }}>
        <Suspense
          fallback={
            <div className="flex h-full items-center justify-center text-muted-foreground">
              Memuat...
            </div>
          }
        >
          {pageContent}
        </Suspense>
      </div>
      </WindowContainerContext.Provider>
      </WindowActiveContext.Provider>
      </WindowIdContext.Provider>
    </div>
  );
});
