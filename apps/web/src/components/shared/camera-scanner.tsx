'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { Camera, CameraOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';

interface CameraScannerProps {
  open: boolean;
  onScan: (code: string) => void;
  onClose: () => void;
}

const NATIVE_FORMATS = [
  'ean_13', 'ean_8', 'code_128', 'code_39',
  'upc_a', 'upc_e', 'itf', 'qr_code',
] as const;

function hasNativeDetector() {
  return typeof window !== 'undefined' && 'BarcodeDetector' in window;
}

export function CameraScanner({ open, onScan, onClose }: CameraScannerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const detectorRef = useRef<any>(null);
  const zxingReaderRef = useRef<any>(null);
  const rafRef = useRef<number>(0);
  const scanningRef = useRef(false);
  const [error, setError] = useState('');
  const [useNative, setUseNative] = useState(true);
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;

  const stopCamera = useCallback(() => {
    scanningRef.current = false;
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    if (zxingReaderRef.current) {
      try { zxingReaderRef.current.reset(); } catch { /* ignore */ }
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const openCameraStream = useCallback(async () => {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: 'environment',
        width: { ideal: 1920 },
        height: { ideal: 1080 },
      },
    });
    streamRef.current = stream;
    const video = videoRef.current;
    if (!video) return false;
    video.srcObject = stream;
    await video.play();
    return true;
  }, []);

  // Strategy 1: Native BarcodeDetector (Chrome/Edge — best for curved surfaces)
  const startNative = useCallback(async () => {
    if (!detectorRef.current) {
      try {
        const BD = (window as any).BarcodeDetector;
        const supported: string[] = await BD.getSupportedFormats();
        const formats = NATIVE_FORMATS.filter((f) => supported.includes(f));
        detectorRef.current = new BD({ formats: formats.length > 0 ? formats : undefined });
      } catch {
        setUseNative(false);
        return false;
      }
    }

    if (!(await openCameraStream())) return false;
    const video = videoRef.current!;

    scanningRef.current = true;
    const scan = async () => {
      if (!scanningRef.current || !video.videoWidth) {
        if (scanningRef.current) rafRef.current = requestAnimationFrame(scan);
        return;
      }
      try {
        const barcodes = await detectorRef.current.detect(video);
        if (barcodes.length > 0 && barcodes[0].rawValue) {
          onScanRef.current(barcodes[0].rawValue);
          return;
        }
      } catch { /* skip frame */ }
      if (scanningRef.current) rafRef.current = requestAnimationFrame(scan);
    };
    rafRef.current = requestAnimationFrame(scan);
    return true;
  }, [openCameraStream]);

  // Strategy 2: @zxing/library fallback (Safari/Firefox)
  const startZxing = useCallback(async () => {
    const { BrowserMultiFormatReader } = await import('@zxing/library');

    if (!(await openCameraStream())) return;
    const video = videoRef.current!;

    const reader = new BrowserMultiFormatReader();
    zxingReaderRef.current = reader;

    scanningRef.current = true;
    const scan = async () => {
      if (!scanningRef.current || !video.videoWidth) {
        if (scanningRef.current) rafRef.current = requestAnimationFrame(scan);
        return;
      }
      try {
        const result = await reader.decodeFromVideoElement(video);
        if (result) {
          onScanRef.current(result.getText());
          return;
        }
      } catch { /* no barcode in frame — skip */ }
      if (scanningRef.current) rafRef.current = requestAnimationFrame(scan);
    };
    rafRef.current = requestAnimationFrame(scan);
  }, [openCameraStream]);

  const startScanner = useCallback(async () => {
    if (!window.isSecureContext) {
      setError('Kamera membutuhkan HTTPS. Buka situs via https:// bukan http://');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Browser tidak mendukung akses kamera.');
      return;
    }

    setError('');

    try {
      if (hasNativeDetector() && useNative) {
        const ok = await startNative();
        if (!ok) await startZxing();
      } else {
        await startZxing();
      }
    } catch (err: any) {
      const name = err?.name || '';
      const msg = err?.message || '';
      if (name === 'NotAllowedError' || msg.includes('NotAllowedError')) {
        setError('Akses kamera ditolak. Izinkan akses kamera di Settings browser.');
      } else if (name === 'NotFoundError' || msg.includes('NotFoundError')) {
        setError('Kamera tidak ditemukan di perangkat ini.');
      } else if (name === 'NotReadableError') {
        setError('Kamera sedang digunakan aplikasi lain.');
      } else {
        setError(`Gagal membuka kamera: ${msg || name || 'unknown'}`);
      }
    }
  }, [useNative, startNative, startZxing]);

  useEffect(() => {
    if (open) {
      const timer = setTimeout(() => startScanner(), 300);
      return () => clearTimeout(timer);
    } else {
      stopCamera();
    }
    return undefined;
  }, [open, startScanner, stopCamera]);

  useEffect(() => {
    return () => { stopCamera(); };
  }, [stopCamera]);

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md p-0 overflow-hidden">
        <DialogHeader className="px-4 pt-4 pb-2">
          <DialogTitle className="flex items-center gap-2">
            <Camera className="h-5 w-5" />
            Scan Barcode / QR
          </DialogTitle>
        </DialogHeader>

        <div className="relative bg-black min-h-[280px]">
          <video
            ref={videoRef}
            className="w-full min-h-[280px] object-cover"
            playsInline
            muted
          />

          {error && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center bg-black">
              <CameraOff className="h-12 w-12 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">{error}</p>
              <Button size="sm" variant="outline" onClick={startScanner}>
                Coba Lagi
              </Button>
            </div>
          )}
        </div>

        <div className="p-3 text-center text-xs text-muted-foreground">
          Arahkan kamera ke barcode atau QR code
        </div>
      </DialogContent>
    </Dialog>
  );
}
