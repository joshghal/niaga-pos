/**
 * Polyfill Fetch API globals for jsdom environment.
 * MSW v2 requires Request/Response/fetch/Headers/TextEncoder/TextDecoder.
 * @see https://mswjs.io/docs/faq#requestresponsetextencoder-is-not-defined-jest
 */
const { TextDecoder, TextEncoder } = require('node:util');
const { ReadableStream, TransformStream, WritableStream } = require('node:stream/web');
const { MessageChannel, MessagePort, BroadcastChannel } = require('node:worker_threads');

Object.defineProperties(globalThis, {
  TextDecoder: { value: TextDecoder },
  TextEncoder: { value: TextEncoder },
  ReadableStream: { value: ReadableStream },
  TransformStream: { value: TransformStream },
  WritableStream: { value: WritableStream },
  MessageChannel: { value: MessageChannel },
  MessagePort: { value: MessagePort },
  BroadcastChannel: { value: BroadcastChannel },
});

// ResizeObserver polyfill for Radix UI components
class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}
Object.defineProperty(globalThis, 'ResizeObserver', {
  value: ResizeObserverMock,
  configurable: true,
});

// Polyfill clearImmediate/setImmediate for jsdom+undici compat
if (typeof globalThis.clearImmediate === 'undefined') {
  (globalThis as any).clearImmediate = (id: any) => clearTimeout(id);
}
if (typeof globalThis.setImmediate === 'undefined') {
  (globalThis as any).setImmediate = (fn: any, ...args: any[]) => setTimeout(fn, 0, ...args);
}

// Patch setTimeout to return objects with .unref() for undici timer compat in jsdom.
// undici's lib/util/timers.js calls fastNowTimeout?.unref() which fails because
// jsdom's setTimeout returns a plain number, not a Node.js Timeout object.
const _origSetTimeout = globalThis.setTimeout;
(globalThis as any).setTimeout = function patchedSetTimeout(...args: any[]) {
  const id = (_origSetTimeout as any).apply(this, args);
  if (typeof id === 'number') {
    return { _id: id, ref() { return this; }, unref() { return this; }, hasRef() { return false; }, refresh() { return this; }, [Symbol.toPrimitive]() { return id; } };
  }
  return id;
};
const _origClearTimeout = globalThis.clearTimeout;
(globalThis as any).clearTimeout = function patchedClearTimeout(id: any) {
  if (id && typeof id === 'object' && '_id' in id) {
    return (_origClearTimeout as any)(id._id);
  }
  return (_origClearTimeout as any)(id);
};

// CRITICAL: Polyfill performance.markResourceTiming BEFORE requiring undici.
// undici binds `performance.markResourceTiming` at module load time (line 327).
// Without this, undici will capture `undefined` and fail when finalizing fetch requests.
if (typeof globalThis.performance === 'undefined') {
  (globalThis as any).performance = {};
}
if (typeof (globalThis.performance as any).markResourceTiming !== 'function') {
  (globalThis.performance as any).markResourceTiming = () => {};
}

const { fetch, Headers, FormData, Request, Response } = require('undici');

Object.defineProperties(globalThis, {
  fetch: { value: fetch, writable: true, configurable: true },
  Headers: { value: Headers, configurable: true },
  FormData: { value: FormData, configurable: true },
  Request: { value: Request, configurable: true },
  Response: { value: Response, configurable: true },
});
