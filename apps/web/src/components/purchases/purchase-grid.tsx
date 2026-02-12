'use client';

import { useState, useRef } from 'react';
import { toast } from 'sonner';
import { usePurchaseStore } from '@/hooks/use-purchase-store';
import { useAuthStore } from '@/hooks/use-auth';
import { productsService } from '@/services/products.service';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

export function PurchaseGrid() {
  const items = usePurchaseStore((s) => s.items);
  const addItem = usePurchaseStore((s) => s.addItem);
  const removeItem = usePurchaseStore((s) => s.removeItem);
  const accessToken = useAuthStore((s) => s.accessToken);

  const [barcode, setBarcode] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const handleLookup = async () => {
    if (!barcode.trim()) return;

    try {
      const product = await productsService.lookupProduct(barcode.trim(), accessToken || '');
      const sellPrice1 = Number(product.sellPrice1);
      const costPriceNum = Number(product.costPrice);
      const margin = costPriceNum > 0 ? ((sellPrice1 - costPriceNum) / costPriceNum) * 100 : 0;
      addItem({
        productId: product.id,
        code: product.code,
        name: product.name,
        unit: product.unit,
        purchasePrice: costPriceNum,
        taxPct: product.taxRate ?? 0,
        lastPurchasePrice: costPriceNum,
        margin: Math.round(margin * 100) / 100,
      });
      setBarcode('');
      inputRef.current?.focus();
    } catch {
      toast.error('Barang tidak ditemukan');
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleLookup();
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <Input
          ref={inputRef}
          placeholder="Kode Barang"
          value={barcode}
          onChange={(e) => setBarcode(e.target.value)}
          onKeyDown={handleKeyDown}
          autoFocus
        />
      </div>
      <div className="border rounded-md overflow-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b bg-muted/50">
              <th className="p-2 text-left">#</th>
              <th className="p-2 text-left">Kode</th>
              <th className="p-2 text-left">Nama Barang</th>
              <th className="p-2 text-left">Satuan</th>
              <th className="p-2 text-right">Qty</th>
              <th className="p-2 text-right">Harga Beli</th>
              <th className="p-2 text-right">Harga Beli Terakhir</th>
              <th className="p-2 text-right">Preview Harga Jual</th>
              <th className="p-2 text-right">Disc1</th>
              <th className="p-2 text-right">Disc2</th>
              <th className="p-2 text-right">Disc3</th>
              <th className="p-2 text-right">Disc4</th>
              <th className="p-2 text-right">Total</th>
              <th className="p-2"></th>
            </tr>
          </thead>
          <tbody>
            {items.map((item, idx) => (
              <tr key={`${item.productId}-${idx}`} className="border-b">
                <td className="p-2">{idx + 1}</td>
                <td className="p-2">{item.code}</td>
                <td className="p-2">{item.name}</td>
                <td className="p-2">{item.unit}</td>
                <td className="p-2 text-right">{item.qty}</td>
                <td className="p-2 text-right font-mono">
                  {new Intl.NumberFormat('id-ID').format(item.purchasePrice)}
                </td>
                <td className="p-2 text-right font-mono text-muted-foreground">
                  {item.lastPurchasePrice > 0 ? new Intl.NumberFormat('id-ID').format(item.lastPurchasePrice) : '-'}
                </td>
                <td className="p-2 text-right font-mono text-muted-foreground">
                  {item.purchasePrice > 0 && item.margin > 0
                    ? new Intl.NumberFormat('id-ID').format(Math.round(item.purchasePrice * (1 + item.margin / 100)))
                    : '-'}
                </td>
                <td className="p-2 text-right">{item.disc1}</td>
                <td className="p-2 text-right">{item.disc2}</td>
                <td className="p-2 text-right">{item.disc3}</td>
                <td className="p-2 text-right">{item.disc4}</td>
                <td className="p-2 text-right font-mono">
                  {new Intl.NumberFormat('id-ID').format(item.lineTotal)}
                </td>
                <td className="p-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => removeItem(idx)}
                    aria-label="Hapus"
                  >
                    &times;
                  </Button>
                </td>
              </tr>
            ))}
            {items.length === 0 && (
              <tr>
                <td colSpan={14} className="p-4 text-center text-muted-foreground">
                  Belum ada barang
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
