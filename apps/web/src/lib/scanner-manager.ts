/**
 * Scanner Manager — hardware barcode scanner (keyboard wedge) detection.
 * Detects fast keystroke bursts from USB/Bluetooth barcode scanners
 * vs normal human typing speed.
 *
 * Camera scanning is handled by html5-qrcode in CameraScanner component.
 */

export type ScanCallback = (code: string) => void;

const INTER_CHAR_THRESHOLD = 60; // ms — max gap between scanner keystrokes
const MIN_BARCODE_LENGTH = 3; // min chars for a valid barcode

let scanCallback: ScanCallback | null = null;
let charBuffer: string[] = [];
let lastKeyTime = 0;
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let keydownHandler: ((e: KeyboardEvent) => void) | null = null;

function flushBuffer() {
  if (charBuffer.length >= MIN_BARCODE_LENGTH && scanCallback) {
    scanCallback(charBuffer.join(''));
  }
  charBuffer = [];
}

function handleKeydown(e: KeyboardEvent) {
  const now = Date.now();

  if (e.key === 'Enter' && charBuffer.length >= MIN_BARCODE_LENGTH) {
    // Fast burst ended with Enter → it's a barcode
    e.preventDefault();
    e.stopPropagation();
    if (flushTimer) clearTimeout(flushTimer);
    flushBuffer();
    return;
  }

  // Only buffer printable single characters
  if (e.key.length !== 1 || e.ctrlKey || e.altKey || e.metaKey) {
    charBuffer = [];
    lastKeyTime = 0;
    return;
  }

  const gap = now - lastKeyTime;
  lastKeyTime = now;

  if (gap > INTER_CHAR_THRESHOLD && charBuffer.length > 0) {
    // Too slow — human typing, reset
    charBuffer = [];
  }

  charBuffer.push(e.key);

  // Reset flush timer
  if (flushTimer) clearTimeout(flushTimer);
  flushTimer = setTimeout(() => {
    charBuffer = [];
  }, INTER_CHAR_THRESHOLD + 20);
}

export function startKeyboardScanner(onScan: ScanCallback) {
  stopKeyboardScanner();
  scanCallback = onScan;
  charBuffer = [];
  lastKeyTime = 0;

  keydownHandler = handleKeydown;
  document.addEventListener('keydown', keydownHandler, true);
}

export function stopKeyboardScanner() {
  if (keydownHandler) {
    document.removeEventListener('keydown', keydownHandler, true);
    keydownHandler = null;
  }
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  scanCallback = null;
  charBuffer = [];
  lastKeyTime = 0;
}
