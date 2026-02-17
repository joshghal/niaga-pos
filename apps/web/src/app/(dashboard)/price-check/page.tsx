'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { useAuthStore } from '@/hooks/use-auth';
import { productsService } from '@/services/products.service';
import { useScanner } from '@/hooks/use-scanner';
import { CameraScanner } from '@/components/shared/camera-scanner';
import { Camera } from 'lucide-react';

interface ProductInfo {
  code: string;
  name: string;
  unit: string;
  prices: { priceLevel: number; sellPrice: number; minQuantity: number }[];
  stockActual: number;
}

export default function PriceCheckPage() {
  const accessToken = useAuthStore((s) => s.accessToken);
  const [barcode, setBarcode] = useState('');
  const [product, setProduct] = useState<ProductInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // Auto-focus input and auto-clear after 5 seconds
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!product) return;
    const timer = setTimeout(() => {
      setProduct(null);
      setBarcode('');
      inputRef.current?.focus();
    }, 5000);
    return () => clearTimeout(timer);
  }, [product]);

  // ESC to clear (preventDefault so window doesn't close)
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && product) {
        e.preventDefault();
        setProduct(null);
        setBarcode('');
        inputRef.current?.focus();
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [product]);

  const handleSearch = useCallback(async (code?: string) => {
    const query = (code ?? barcode).trim();
    if (!query || !accessToken) return;
    setLoading(true);
    setBarcode(query);
    try {
      const res = await productsService.getProducts(
        { search: query, limit: 1 },
        accessToken
      );
      if ((res?.data ?? []).length > 0) {
        const p = (res?.data ?? [])[0];
        setProduct({
          code: p.code,
          name: p.name,
          unit: p.unit,
          prices: (p as any).prices || [],
          stockActual: p.stockActual,
        });
      } else {
        setProduct(null);
      }
    } catch {
      setProduct(null);
    } finally {
      setLoading(false);
    }
  }, [barcode, accessToken]);

  const { cameraOpen, openCamera, closeCamera, handleCameraScan } = useScanner({
    onScan: (code) => handleSearch(code),
    hardware: true, // Price check page benefits from hardware scanner
  });

  return (
    <div className="flex h-full flex-col items-center justify-center gap-8 p-8 bg-white">
      <h1 className="text-3xl font-bold">Cek Harga</h1>

      <div className="w-full max-w-md flex gap-2">
        <input
          ref={inputRef}
          type="text"
          value={barcode}
          onChange={(e) => setBarcode(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
          placeholder="Scan barcode atau ketik kode barang..."
          className="flex-1 rounded-lg border-2 border-gray-300 px-6 py-4 text-2xl text-center focus:border-blue-500 focus:outline-none"
          autoFocus
        />
        <button
          onClick={openCamera}
          className="shrink-0 rounded-lg border-2 border-gray-300 px-4 py-4 text-gray-600 hover:bg-gray-50 hover:border-blue-400 transition-colors"
          title="Scan dengan Kamera"
        >
          <Camera className="h-8 w-8" />
        </button>
      </div>

      {loading && <p className="text-xl text-gray-500">Mencari...</p>}

      {product && (
        <div className="w-full max-w-lg rounded-xl border-2 border-blue-500 bg-blue-50 p-8 text-center">
          <p className="text-lg text-gray-600">{product.code}</p>
          <h2 className="text-3xl font-bold mt-2">{product.name}</h2>
          <p className="text-lg text-gray-500 mt-1">{product.unit}</p>

          <div className="mt-6 space-y-2">
            {product.prices.length > 0 ? (
              product.prices
                .sort((a, b) => a.priceLevel - b.priceLevel)
                .map((p) => (
                  <div key={p.priceLevel} className="flex justify-between items-center px-4">
                    <span className="text-xl text-gray-600">
                      Harga {p.priceLevel}
                      {p.minQuantity > 0 ? ` (min ${p.minQuantity})` : ''}
                    </span>
                    <span className="text-3xl font-bold text-blue-700">
                      Rp {p.sellPrice.toLocaleString('id-ID')}
                    </span>
                  </div>
                ))
            ) : (
              <p className="text-xl text-gray-500">Harga belum diatur</p>
            )}
          </div>

          <p className="mt-4 text-sm text-gray-400">
            Stok: {Number(product.stockActual).toLocaleString('id-ID')} {product.unit}
          </p>
          <p className="mt-2 text-xs text-gray-400">Otomatis hilang dalam 5 detik...</p>
        </div>
      )}

      {!product && !loading && barcode && (
        <p className="text-xl text-red-500">Barang tidak ditemukan</p>
      )}

      <CameraScanner open={cameraOpen} onScan={handleCameraScan} onClose={closeCamera} />
    </div>
  );
}
