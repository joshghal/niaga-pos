'use client';

import { useEffect, useRef, useCallback, useState } from 'react';
import { startKeyboardScanner, stopKeyboardScanner } from '@/lib/scanner-manager';

interface UseScannerOptions {
  /** Called when a barcode is scanned (hardware or camera). */
  onScan: (code: string) => void;
  /** Enable hardware keyboard-wedge scanner listener. Default true. */
  hardware?: boolean;
}

/**
 * Unified scanner hook — handles hardware (keyboard wedge) scanner
 * and provides camera scanner trigger.
 *
 * Usage:
 *   const { cameraOpen, openCamera, closeCamera } = useScanner({
 *     onScan: (code) => lookupProduct(code),
 *   });
 */
export function useScanner({ onScan, hardware = true }: UseScannerOptions) {
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;

  const [cameraOpen, setCameraOpen] = useState(false);

  // Hardware scanner (keyboard wedge)
  useEffect(() => {
    if (!hardware) return;

    startKeyboardScanner((code) => {
      onScanRef.current(code);
    });

    return () => {
      stopKeyboardScanner();
    };
  }, [hardware]);

  const openCamera = useCallback(() => setCameraOpen(true), []);
  const closeCamera = useCallback(() => setCameraOpen(false), []);

  const handleCameraScan = useCallback((code: string) => {
    onScanRef.current(code);
    setCameraOpen(false);
  }, []);

  return {
    cameraOpen,
    openCamera,
    closeCamera,
    handleCameraScan,
  };
}
