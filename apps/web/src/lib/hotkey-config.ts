const STORAGE_KEY = 'kompres-hotkey-map';

export const DEFAULT_HOTKEY_MAP: Record<string, string> = {
  add: 'F2',
  edit: 'F3',
  save: 'F4',
  delete: 'F5',
  cancel: 'F6',
  print: 'F7',
  export: 'F8',
  close: 'Escape',
};

export function getHotkeyMap(): Record<string, string> {
  if (typeof window === 'undefined') return { ...DEFAULT_HOTKEY_MAP };
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      const parsed = JSON.parse(stored);
      return { ...DEFAULT_HOTKEY_MAP, ...parsed };
    }
  } catch {
    // corrupt data — fall back to defaults
  }
  return { ...DEFAULT_HOTKEY_MAP };
}

export function saveHotkeyMap(map: Record<string, string>): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
}
