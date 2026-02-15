'use client';

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { X, Minus, Pin, PinOff, Maximize2, Minimize2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useWindowStore, type WindowDef } from '@/hooks/use-window-store';
import { routeRegistry } from './registry';
import { WindowContainerContext, WindowActiveContext } from './window-context';

interface WindowProps {
  window: WindowDef;
  canvasBounds: { width: number; height: number };
}

export function Window({ window: win, canvasBounds }: WindowProps) {
  const { closeWindow, focusWindow, togglePin, minimizeWindow, maximizeWindow, moveWindow, activeWindowId } = useWindowStore();
  const [containerEl, setContainerEl] = useState<HTMLDivElement | null>(null);
  const dragRef = useRef<{ startX: number; startY: number; startPosX: number; startPosY: number } | null>(null);
  const isActive = activeWindowId === win.id;

  // Esc closes this window (deferred so CRUDToolbar / Radix can preventDefault first)
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const handler = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      t = setTimeout(() => {
        if (e.defaultPrevented) return;
        // Read latest active window from store (avoids stale closure)
        if (useWindowStore.getState().activeWindowId !== win.id) return;
        closeWindow(win.id);
      }, 0);
    };
    window.addEventListener('keydown', handler);
    return () => { window.removeEventListener('keydown', handler); clearTimeout(t); };
  }, [win.id, closeWindow]);

  // Clamp position so at least 100px visible
  const clampPosition = useCallback(
    (x: number, y: number) => ({
      x: Math.max(-win.size.width + 100, Math.min(x, canvasBounds.width - 100)),
      y: Math.max(0, Math.min(y, canvasBounds.height - 60)),
    }),
    [win.size.width, canvasBounds.width, canvasBounds.height],
  );

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      focusWindow(win.id);
      dragRef.current = {
        startX: e.clientX,
        startY: e.clientY,
        startPosX: win.position.x,
        startPosY: win.position.y,
      };

      const handleMouseMove = (ev: MouseEvent) => {
        if (!dragRef.current) return;
        const dx = ev.clientX - dragRef.current.startX;
        const dy = ev.clientY - dragRef.current.startY;
        const newPos = clampPosition(
          dragRef.current.startPosX + dx,
          dragRef.current.startPosY + dy,
        );
        moveWindow(win.id, newPos);
      };

      const handleMouseUp = () => {
        dragRef.current = null;
        document.removeEventListener('mousemove', handleMouseMove);
        document.removeEventListener('mouseup', handleMouseUp);
      };

      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
    },
    [win.id, win.position, focusWindow, moveWindow, clampPosition],
  );

  const handleMaximize = useCallback(() => {
    maximizeWindow(win.id);
  }, [win.id, maximizeWindow]);

  const entry = routeRegistry[win.route];
  if (!entry) return null;

  const PageComponent = entry.component;

  const style: React.CSSProperties = win.maximized
    ? {
        position: 'absolute',
        left: 0,
        top: 0,
        width: canvasBounds.width,
        height: canvasBounds.height - 40, // leave room for taskbar
        zIndex: win.zIndex,
      }
    : {
        position: 'absolute',
        left: win.position.x,
        top: win.position.y,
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
        if (!isActive) focusWindow(win.id);
      }}
    >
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
              togglePin(win.id);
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
              minimizeWindow(win.id);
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
              closeWindow(win.id);
            }}
            title="Tutup"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto p-4">
        <Suspense
          fallback={
            <div className="flex h-full items-center justify-center text-muted-foreground">
              Memuat...
            </div>
          }
        >
          <PageComponent />
        </Suspense>
      </div>
      </WindowContainerContext.Provider>
      </WindowActiveContext.Provider>
    </div>
  );
}
