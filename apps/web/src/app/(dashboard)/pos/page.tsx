'use client';

import { useState, useEffect, useCallback } from 'react';
import { PosHeader } from '@/components/pos/pos-header';
import { PosGrid } from '@/components/pos/pos-grid';
import { PosFooter } from '@/components/pos/pos-footer';
import { PosSaveButton } from '@/components/pos/pos-save-button';
import { ProductSearch } from '@/components/pos/product-search';
import { usePosStore } from '@/hooks/use-pos-store';
import { useAuthStore } from '@/hooks/use-auth';
import { useHotkeys } from '@/hooks/use-hotkeys';
import { customersService, type CustomerDetail } from '@/services/customers.service';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { ScanBarcode, Camera } from 'lucide-react';
import { productsService, type Product } from '@/services/products.service';
import { useScanner } from '@/hooks/use-scanner';
import { CameraScanner } from '@/components/shared/camera-scanner';
import { toast } from 'sonner';

export default function PosPage() {
  const [searchOpen, setSearchOpen] = useState(false);
  const [customerData, setCustomerData] = useState<CustomerDetail | null>(null);
  const [barcodeInput, setBarcodeInput] = useState('');
  const [scannerMode, setScannerMode] = useState(false);
  const addItem = usePosStore((s) => s.addItem);
  const removeItem = usePosStore((s) => s.removeItem);
  const updateItemDiscount = usePosStore((s) => s.updateItemDiscount);
  const items = usePosStore((s) => s.items);
  const clear = usePosStore((s) => s.clear);
  const customerId = usePosStore((s) => s.customerId);
  const setCustomerId = usePosStore((s) => s.setCustomerId);
  const notes = usePosStore((s) => s.notes);
  const setNotes = usePosStore((s) => s.setNotes);
  const costPriceMode = usePosStore((s) => s.costPriceMode);
  const setCostPriceMode = usePosStore((s) => s.setCostPriceMode);
  const accessToken = useAuthStore((s) => s.accessToken);
  const user = useAuthStore((s) => s.user);
  const isAdmin = user?.role === 'super_admin' || user?.role === 'admin';

  const handleDeleteLast = useCallback(() => {
    const currentItems = usePosStore.getState().items;
    if (currentItems.length > 0) {
      removeItem(currentItems.length - 1);
    }
  }, [removeItem]);

  useHotkeys({
    f1: () => setSearchOpen(true),
    f5: handleDeleteLast,
    f6: () => clear(),
    f7: () => {
      const btn = document.querySelector<HTMLButtonElement>('button[aria-label="Simpan"]');
      btn?.click();
    },
    f8: () => {
      const trigger = document.querySelector<HTMLButtonElement>('[data-pos-customer] button');
      trigger?.focus();
      trigger?.click();
    },
    'ctrl+b': () => setScannerMode((prev) => !prev),
    escape: () => {
      if (searchOpen) { setSearchOpen(false); return; }
      if (usePosStore.getState().items.length > 0) { clear(); return; }
      return false;
    },
  });

  // Auto-select UMUM on mount if no customer selected
  useEffect(() => {
    if (!customerId) {
      customersService.getCustomers({ search: '0000', limit: 1 }, accessToken || '').then((res) => {
        const umum = (res?.data ?? []).find((c) => c.code === '0000');
        if (umum) {
          setCustomerId(umum.id);
        }
      }).catch(() => {});
    }
  }, [customerId, setCustomerId, accessToken]);

  // Fetch customer detail when customerId changes
  useEffect(() => {
    if (customerId) {
      customersService.getCustomer(customerId, accessToken || '').then(setCustomerData).catch(() => setCustomerData(null));
    } else {
      setCustomerData(null);
    }
  }, [customerId, accessToken]);

  // Apply customer defaultDiscount to items when customer data loads
  useEffect(() => {
    if (customerData && customerData.defaultDiscount > 0) {
      items.forEach((item, idx) => {
        if (item.discount === 0) {
          updateItemDiscount(idx, customerData.defaultDiscount);
        }
      });
    }
  }, [customerData, items, updateItemDiscount]);

  const isUmum = customerData?.code === '0000';

  const handleProductSelect = (product: Product, qty?: number) => {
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
      taxPct: product.taxRate ?? 0,
      qty,
      packInfo,
    });
  };

  const handleBarcodeScan = useCallback(async (input: string) => {
    if (!input.trim()) return;
    let barcode = input.trim();
    let qty: number | undefined;

    // Parse N*CODE pattern (e.g., "5*ABC123")
    const wildcardMatch = barcode.match(/^(\d+)\*(.+)$/);
    if (wildcardMatch) {
      qty = parseInt(wildcardMatch[1], 10);
      barcode = wildcardMatch[2];
    }

    try {
      const product = await productsService.lookupProduct(barcode, accessToken || '');
      handleProductSelect(product, qty);
    } catch {
      toast.error(`Barang tidak ditemukan: ${barcode}`);
    }
    setBarcodeInput('');
  }, [accessToken, handleProductSelect]);

  // Hardware scanner (keyboard wedge) + camera scanner
  const { cameraOpen, openCamera, closeCamera, handleCameraScan } = useScanner({
    onScan: handleBarcodeScan,
    hardware: scannerMode,
  });

  return (
    <div className="flex h-full flex-col gap-4">
      <div className="flex items-center justify-between">
        <PosHeader />
        <div className="flex items-center gap-3 px-4">
          <Button
            variant={scannerMode ? 'default' : 'outline'}
            size="sm"
            onClick={() => setScannerMode((prev) => !prev)}
            title="Mode Scanner (Ctrl+B)"
            data-testid="scanner-toggle"
            className="gap-1.5"
          >
            <ScanBarcode className="h-4 w-4" />
            {scannerMode ? 'Scanner ON' : 'Scanner'}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={openCamera}
            title="Scan dengan Kamera"
            className="gap-1.5"
          >
            <Camera className="h-4 w-4" />
            Kamera
          </Button>
          {isAdmin && (
            <div className="flex items-center gap-2">
              <Checkbox
                id="cost-price-mode"
                checked={costPriceMode}
                onCheckedChange={(checked) => setCostPriceMode(!!checked)}
                data-testid="cost-price-toggle"
              />
              <Label htmlFor="cost-price-mode" className="cursor-pointer text-sm">
                Jual Modal
              </Label>
            </div>
          )}
        </div>
      </div>
      <div className="flex-1 overflow-auto">
        <PosGrid />
      </div>
      <div className="flex gap-2 px-4">
        <Input
          placeholder="Scan barcode (contoh: 5*ABC123)..."
          value={barcodeInput}
          onChange={(e) => setBarcodeInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleBarcodeScan(barcodeInput);
            }
          }}
          className={`max-w-xs ${scannerMode ? 'ring-2 ring-primary border-primary' : ''}`}
          data-testid="barcode-input"
          autoFocus={scannerMode}
        />
        <Input
          placeholder="Catatan..."
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className="max-w-md"
        />
      </div>
      <PosFooter customerPoints={customerData?.points ? Number(customerData.points) : 0} />
      <div className="flex justify-end gap-2 px-4 pb-2">
        <PosSaveButton
          isUmum={isUmum}
          creditLimit={customerData ? Number(customerData.creditLimit) : undefined}
          outstandingAr={customerData ? Number(customerData.outstandingAr) : undefined}
          customerName={customerData?.name}
          depositBalance={customerData ? Number(customerData.depositBalance) : undefined}
        />
      </div>
      <ProductSearch
        open={searchOpen}
        onOpenChange={setSearchOpen}
        onSelect={handleProductSelect}
      />
      <CameraScanner
        open={cameraOpen}
        onScan={handleCameraScan}
        onClose={closeCamera}
      />
    </div>
  );
}
