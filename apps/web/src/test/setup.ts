import '@testing-library/jest-dom';
import { server } from './msw/server';

// Polyfill clearImmediate/setImmediate for jsdom+undici compat
if (typeof globalThis.clearImmediate === 'undefined') {
  (globalThis as any).clearImmediate = (id: any) => clearTimeout(id);
}
if (typeof globalThis.setImmediate === 'undefined') {
  (globalThis as any).setImmediate = (fn: any, ...args: any[]) => setTimeout(fn, 0, ...args);
}

// Polyfill Performance.markResourceTiming for undici in jsdom
if (typeof globalThis.performance !== 'undefined' && !(globalThis.performance as any).markResourceTiming) {
  (globalThis.performance as any).markResourceTiming = () => {};
}

beforeAll(() => server.listen({ onUnhandledRequest: 'bypass' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());
