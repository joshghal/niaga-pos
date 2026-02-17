'use client';

import { useRef, useState, useEffect, memo } from 'react';
import { Monitor } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useWindowStore } from '@/hooks/use-window-store';
import { Window } from './window';
import { cn } from '@/lib/utils';

export function WindowCanvas() {
  // Only re-render when the SET of visible/minimized IDs changes — not on position/focus updates
  const visibleIds = useWindowStore(useShallow((s) =>
    s.windows.filter((w) => !w.minimized).map((w) => w.id)
  ));
  const minimizedIds = useWindowStore(useShallow((s) =>
    s.windows.filter((w) => w.minimized).map((w) => w.id)
  ));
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

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      {/* Window Area */}
      <div ref={canvasRef} className="relative flex-1 overflow-hidden bg-muted/30">
        {visibleIds.length === 0 && minimizedIds.length === 0 && (
          <div className="flex h-full flex-col items-center justify-center gap-3 text-muted-foreground/60">
            <Monitor className="h-16 w-16" />
            <p className="text-lg">Pilih menu untuk memulai</p>
            <p className="text-sm">Klik item di sidebar untuk membuka window</p>
          </div>
        )}

        {visibleIds.map((id) => (
          <Window key={id} id={id} canvasBounds={canvasBounds} />
        ))}
      </div>

      {/* Taskbar — only show when there are minimized windows */}
      {minimizedIds.length > 0 && (
        <div className="flex h-10 items-center gap-1 border-t bg-card px-2">
          {minimizedIds.map((id) => (
            <TaskbarButton key={id} id={id} />
          ))}
        </div>
      )}
    </div>
  );
}

/** Taskbar button reads its own data — only re-renders when its window changes */
const TaskbarButton = memo(function TaskbarButton({ id }: { id: string }) {
  const title = useWindowStore((s) => s.windows.find((w) => w.id === id)?.title ?? '');
  const isActive = useWindowStore((s) => s.activeWindowId === id);
  const restoreWindow = useWindowStore((s) => s.restoreWindow);

  return (
    <button
      className={cn(
        'flex items-center gap-1.5 rounded px-3 py-1 text-xs font-medium transition-colors',
        isActive
          ? 'bg-primary text-primary-foreground'
          : 'bg-muted text-muted-foreground hover:bg-accent hover:text-accent-foreground',
      )}
      onClick={() => restoreWindow(id)}
      title={title}
    >
      <span className="max-w-[120px] truncate">{title}</span>
    </button>
  );
});
