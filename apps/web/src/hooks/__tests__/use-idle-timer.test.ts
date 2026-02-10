import { renderHook, act } from '@testing-library/react';
import { useIdleTimer } from '../use-idle-timer';

describe('useIdleTimer', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('does not trigger before timeout', () => {
    const onIdle = jest.fn();
    renderHook(() => useIdleTimer({ timeout: 5000, onIdle }));

    act(() => {
      jest.advanceTimersByTime(4999);
    });

    expect(onIdle).not.toHaveBeenCalled();
  });

  it('triggers onIdle callback after inactivity period', () => {
    const onIdle = jest.fn();
    renderHook(() => useIdleTimer({ timeout: 5000, onIdle }));

    act(() => {
      jest.advanceTimersByTime(5000);
    });

    expect(onIdle).toHaveBeenCalledTimes(1);
  });

  it('resets timer on mousemove', () => {
    const onIdle = jest.fn();
    renderHook(() => useIdleTimer({ timeout: 5000, onIdle }));

    act(() => {
      jest.advanceTimersByTime(3000);
    });

    act(() => {
      document.dispatchEvent(new MouseEvent('mousemove'));
    });

    act(() => {
      jest.advanceTimersByTime(3000);
    });

    expect(onIdle).not.toHaveBeenCalled();
  });

  it('resets timer on keydown', () => {
    const onIdle = jest.fn();
    renderHook(() => useIdleTimer({ timeout: 5000, onIdle }));

    act(() => {
      jest.advanceTimersByTime(3000);
    });

    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown'));
    });

    act(() => {
      jest.advanceTimersByTime(3000);
    });

    expect(onIdle).not.toHaveBeenCalled();
  });
});
