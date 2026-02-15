'use client';

import { useRef, useState, useEffect } from 'react';
import { Monitor } from 'lucide-react';
import { useWindowStore } from '@/hooks/use-window-store';
import { Window } from './window';
import { cn } from '@/lib/utils';

export function WindowCanvas() {
  const { windows, activeWindowId, focusWindow, restoreWindow } = useWindowStore();
  const canvasRef = useRef<HTMLDivElement>(null);
  const [canvasBounds, setCanvasBounds] = useState({ width: 1200, height: 700 });

  // Track canvas size for window bounds clamping
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) {
        setCanvasBounds({
          width: entry.contentRect.width,
          height: entry.contentRect.height,
        });
      }
    });

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const visibleWindows = windows.filter((w) => !w.minimized);
  const minimizedWindows = windows.filter((w) => w.minimized);

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      {/* Window Area */}
      <div ref={canvasRef} className="relative flex-1 overflow-hidden bg-muted/30">
        {visibleWindows.length === 0 && minimizedWindows.length === 0 && (
          <div className="flex h-full flex-col items-center justify-center gap-3 text-muted-foreground/60">
            <Monitor className="h-16 w-16" />
            <p className="text-lg">Pilih menu untuk memulai</p>
            <p className="text-sm">Klik item di sidebar untuk membuka window</p>
          </div>
        )}

        {visibleWindows.map((win) => (
          <Window key={win.id} window={win} canvasBounds={canvasBounds} />
        ))}
      </div>

      {/* Taskbar — only show when there are minimized windows */}
      {minimizedWindows.length > 0 && (
        <div className="flex h-10 items-center gap-1 border-t bg-card px-2">
          {minimizedWindows.map((win) => (
            <button
              key={win.id}
              className={cn(
                'flex items-center gap-1.5 rounded px-3 py-1 text-xs font-medium transition-colors',
                activeWindowId === win.id
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-muted text-muted-foreground hover:bg-accent hover:text-accent-foreground',
              )}
              onClick={() => restoreWindow(win.id)}
              title={win.title}
            >
              <span className="max-w-[120px] truncate">{win.title}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
