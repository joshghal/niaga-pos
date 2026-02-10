import { renderHook } from '@testing-library/react';
import { useHotkeys } from '../use-hotkeys';

describe('useHotkeys', () => {
  it('calls handler on Alt+S keydown', () => {
    const handler = jest.fn();
    renderHook(() => useHotkeys({ 'alt+s': handler }));

    const event = new KeyboardEvent('keydown', { key: 's', altKey: true, bubbles: true });
    document.dispatchEvent(event);

    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('calls handler on Alt+B keydown', () => {
    const handler = jest.fn();
    renderHook(() => useHotkeys({ 'alt+b': handler }));

    const event = new KeyboardEvent('keydown', { key: 'b', altKey: true, bubbles: true });
    document.dispatchEvent(event);

    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('calls handler on Ctrl+K keydown', () => {
    const handler = jest.fn();
    renderHook(() => useHotkeys({ 'ctrl+k': handler }));

    const event = new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true });
    document.dispatchEvent(event);

    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('does not fire when input is focused', () => {
    const handler = jest.fn();
    renderHook(() => useHotkeys({ 'alt+s': handler }));

    const input = document.createElement('input');
    document.body.appendChild(input);
    input.focus();

    const event = new KeyboardEvent('keydown', { key: 's', altKey: true, bubbles: true });
    input.dispatchEvent(event);

    expect(handler).not.toHaveBeenCalled();
    document.body.removeChild(input);
  });

  it('cleans up event listener on unmount', () => {
    const handler = jest.fn();
    const { unmount } = renderHook(() => useHotkeys({ 'alt+s': handler }));
    unmount();

    const event = new KeyboardEvent('keydown', { key: 's', altKey: true, bubbles: true });
    document.dispatchEvent(event);

    expect(handler).not.toHaveBeenCalled();
  });

  it('fires F1 handler even when input is focused', () => {
    const handler = jest.fn();
    renderHook(() => useHotkeys({ f1: handler }));

    const input = document.createElement('input');
    document.body.appendChild(input);
    input.focus();

    const event = new KeyboardEvent('keydown', { key: 'F1', bubbles: true });
    input.dispatchEvent(event);

    expect(handler).toHaveBeenCalledTimes(1);
    document.body.removeChild(input);
  });

  it('fires Escape handler even when input is focused', () => {
    const handler = jest.fn();
    renderHook(() => useHotkeys({ escape: handler }));

    const input = document.createElement('input');
    document.body.appendChild(input);
    input.focus();

    const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true });
    input.dispatchEvent(event);

    expect(handler).toHaveBeenCalledTimes(1);
    document.body.removeChild(input);
  });
});
