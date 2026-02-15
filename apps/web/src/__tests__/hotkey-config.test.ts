import { getHotkeyMap, saveHotkeyMap, DEFAULT_HOTKEY_MAP } from '@/lib/hotkey-config';

describe('hotkey-config', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('getHotkeyMap returns defaults when no localStorage', () => {
    const map = getHotkeyMap();
    expect(map).toEqual(DEFAULT_HOTKEY_MAP);
    expect(map.add).toBe('F2');
    expect(map.edit).toBe('F3');
    expect(map.save).toBe('F4');
    expect(map.delete).toBe('F5');
    expect(map.cancel).toBe('F6');
    expect(map.print).toBe('F7');
    expect(map.export).toBe('F8');
    expect(map.close).toBe('Escape');
  });

  it('getHotkeyMap returns stored values', () => {
    const custom = { add: 'F9', edit: 'F10', save: 'F11', delete: 'F12', cancel: 'F1', print: 'F2', export: 'F3', close: 'F4' };
    localStorage.setItem('kompres-hotkey-map', JSON.stringify(custom));

    const map = getHotkeyMap();
    expect(map.add).toBe('F9');
    expect(map.edit).toBe('F10');
    expect(map.save).toBe('F11');
    expect(map.delete).toBe('F12');
    expect(map.cancel).toBe('F1');
    expect(map.print).toBe('F2');
    expect(map.export).toBe('F3');
    expect(map.close).toBe('F4');
  });

  it('saveHotkeyMap persists to localStorage', () => {
    const custom = { add: 'F9', edit: 'F10', save: 'F11', delete: 'F12', cancel: 'F1', print: 'F2', export: 'F3', close: 'F4' };
    saveHotkeyMap(custom);

    const stored = localStorage.getItem('kompres-hotkey-map');
    expect(stored).toBeTruthy();
    expect(JSON.parse(stored!)).toEqual(custom);
  });

  it('getHotkeyMap handles corrupt localStorage data', () => {
    localStorage.setItem('kompres-hotkey-map', 'not valid json!!!');

    const map = getHotkeyMap();
    // Should fall back to defaults
    expect(map).toEqual(DEFAULT_HOTKEY_MAP);
  });

  it('saved map merges with defaults (partial overrides)', () => {
    // Only override 2 keys
    const partial = { add: 'F9', delete: 'F12' };
    localStorage.setItem('kompres-hotkey-map', JSON.stringify(partial));

    const map = getHotkeyMap();
    // Overridden keys
    expect(map.add).toBe('F9');
    expect(map.delete).toBe('F12');
    // Non-overridden keys should be defaults
    expect(map.edit).toBe('F3');
    expect(map.save).toBe('F4');
    expect(map.cancel).toBe('F6');
    expect(map.print).toBe('F7');
    expect(map.export).toBe('F8');
    expect(map.close).toBe('Escape');
  });
});
