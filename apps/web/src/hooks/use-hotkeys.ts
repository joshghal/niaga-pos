import { useEffect, useCallback, useRef } from 'react';
import { useWindowActive } from '@/components/window-manager/window-context';

type HotkeyHandler = () => unknown;
type HotkeyMap = Record<string, HotkeyHandler>;

function parseKey(combo: string) {
  const parts = combo.toLowerCase().split('+');
  return {
    ctrl: parts.includes('ctrl'),
    alt: parts.includes('alt'),
    shift: parts.includes('shift'),
    key: parts[parts.length - 1],
  };
}

function isFunctionKey(key: string): boolean {
  return /^f\d{1,2}$/i.test(key);
}

export function useHotkeys(hotkeys: HotkeyMap) {
  const hotkeyRef = useRef(hotkeys);
  hotkeyRef.current = hotkeys;

  // Window-awareness: only process hotkeys for the active window
  const isWindowActive = useWindowActive();
  const isWindowActiveRef = useRef(isWindowActive);
  isWindowActiveRef.current = isWindowActive;

  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    // Skip hotkeys for inactive windows — prevents cross-window interference
    if (!isWindowActiveRef.current) return;

    const target = e.target as HTMLElement;
    const tag = target.tagName;
    const isInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;

    // Allow function keys and Escape even in inputs; block other hotkeys in inputs
    if (isInput && !isFunctionKey(e.key) && e.key !== 'Escape') {
      return;
    }

    for (const [combo, handler] of Object.entries(hotkeyRef.current)) {
      const parsed = parseKey(combo);
      if (
        e.key.toLowerCase() === parsed.key &&
        e.ctrlKey === parsed.ctrl &&
        e.altKey === parsed.alt &&
        e.shiftKey === parsed.shift
      ) {
        const result = handler();
        if (result !== false) e.preventDefault();
        return;
      }
    }
  }, []);

  useEffect(() => {
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);
}
