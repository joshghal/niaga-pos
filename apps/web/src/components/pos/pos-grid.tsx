'use client';

import { useState, useRef } from 'react';
import { toast } from 'sonner';
import { Trash2, Lock } from 'lucide-react';
import { usePosStore } from '@/hooks/use-pos-store';
import { useAuthStore } from '@/hooks/use-auth';
import { productsService } from '@/services/products.service';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';

function formatNumber(n: number): string {
  return new Intl.NumberFormat('id-ID').format(n);
}

export function PosGrid() {
  const items = usePosStore((s) => s.items);
  const addItem = usePosStore((s) => s.addItem);
  const removeItem = usePosStore((s) => s.removeItem);
  const updateItemQty = usePosStore((s) => s.updateItemQty);
  const updateItemDiscount = usePosStore((s) => s.updateItemDiscount);
  const accessToken = useAuthStore((s) => s.accessToken);
  const [barcode, setBarcode] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const handleBarcodeSubmit = async () => {
    if (!barcode.trim()) return;

    let code = barcode.trim();
    let qty = 1;

    // Parse qty*code format
    const parts = code.split('*');
    if (parts.length === 2 && !isNaN(Number(parts[0]))) {
      qty = parseInt(parts[0], 10);
      code = parts[1];
    }

    try {
      const product = await productsService.lookupProduct(code, accessToken || '');
      if (product.stockActual <= 0) {
        toast.warning('Stok barang kosong!');
      }
      const packInfo = product.packQuantity && product.packQuantity > 1
        ? `1 ${product.unit} = ${product.packQuantity} Pcs`
        : undefined;
      const price = Number(product.sellPrice1) || 0;
      addItem({
        productId: product.id,
        code: product.code,
        name: product.name,
        unit: product.unit,
        sellPrice: price,
        costPrice: Number(product.costPrice) || 0,
        stockActual: product.stockActual,
        qty,
        taxPct: product.taxRate ?? 0,
        packInfo,
        isPriceLocked: product.isPriceLocked,
      });
      setBarcode('');
    } catch {
      toast.error('Barang tidak ditemukan');
    }

    inputRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleBarcodeSubmit();
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2">
        <Input
          ref={inputRef}
          placeholder="Kode/Barcode barang..."
          value={barcode}
          onChange={(e) => setBarcode(e.target.value)}
          onKeyDown={handleKeyDown}
          className="max-w-xs"
          autoFocus
        />
      </div>
      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10">#</TableHead>
              <TableHead className="w-24">Kode</TableHead>
              <TableHead>Nama Barang</TableHead>
              <TableHead className="w-16">Satuan</TableHead>
              <TableHead className="w-16 text-right">Qty</TableHead>
              <TableHead className="w-24 text-right">Harga</TableHead>
              <TableHead className="w-16 text-right">Disc%</TableHead>
              <TableHead className="w-28 text-right">Total</TableHead>
              <TableHead className="w-10" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} className="text-center text-muted-foreground py-8">
                  Scan barcode atau tekan F1 untuk mencari barang
                </TableCell>
              </TableRow>
            ) : (
              items.map((item, idx) => (
                <TableRow key={item.productId}>
                  <TableCell>{idx + 1}</TableCell>
                  <TableCell className="font-mono">{item.code}</TableCell>
                  <TableCell>
                    <div>{item.name}</div>
                    {item.packInfo && (
                      <div className="text-xs text-muted-foreground">{item.packInfo}</div>
                    )}
                  </TableCell>
                  <TableCell>{item.unit}</TableCell>
                  <TableCell className="text-right">
                    <Input
                      type="number"
                      value={item.qty}
                      onChange={(e) => updateItemQty(idx, Number(e.target.value))}
                      className="h-7 w-14 text-right"
                      min={1}
                    />
                  </TableCell>
                  <TableCell className="text-right font-mono">
                    <div className="flex items-center justify-end gap-1">
                      {item.isPriceLocked && <Lock className="h-3 w-3 text-muted-foreground" />}
                      <span>{formatNumber(item.sellPrice)}</span>
                    </div>
                  </TableCell>
                  <TableCell className="text-right">
                    <Input
                      type="number"
                      value={item.discount}
                      onChange={(e) => updateItemDiscount(idx, Number(e.target.value))}
                      className="h-7 w-14 text-right"
                      min={0}
                      max={100}
                    />
                  </TableCell>
                  <TableCell className="text-right font-mono font-medium">
                    {formatNumber(item.lineTotal)}
                  </TableCell>
                  <TableCell>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7"
                      onClick={() => removeItem(idx)}
                    >
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
