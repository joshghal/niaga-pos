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
import type { Product } from '@/services/products.service';

export default function PosPage() {
  const [searchOpen, setSearchOpen] = useState(false);
  const [customerData, setCustomerData] = useState<CustomerDetail | null>(null);
  const addItem = usePosStore((s) => s.addItem);
  const removeItem = usePosStore((s) => s.removeItem);
  const updateItemDiscount = usePosStore((s) => s.updateItemDiscount);
  const items = usePosStore((s) => s.items);
  const clear = usePosStore((s) => s.clear);
  const customerId = usePosStore((s) => s.customerId);
  const setCustomerId = usePosStore((s) => s.setCustomerId);
  const notes = usePosStore((s) => s.notes);
  const setNotes = usePosStore((s) => s.setNotes);
  const accessToken = useAuthStore((s) => s.accessToken);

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
    escape: () => {
      if (searchOpen) {
        setSearchOpen(false);
      } else if (usePosStore.getState().items.length > 0) {
        clear();
      }
    },
  });

  // Auto-select UMUM on mount if no customer selected
  useEffect(() => {
    if (!customerId) {
      customersService.getCustomers({ search: '0000', limit: 1 }, accessToken || '').then((res) => {
        const umum = res.data.find((c) => c.code === '0000');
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

  const handleProductSelect = (product: Product) => {
    addItem({
      productId: product.id,
      code: product.code,
      name: product.name,
      unit: product.unit,
      sellPrice: Number(product.sellPrice1),
      costPrice: Number(product.costPrice),
      stockActual: product.stockActual,
      taxPct: product.taxRate ?? 0,
    });
  };

  return (
    <div className="flex h-full flex-col gap-4">
      <PosHeader />
      <div className="flex-1 overflow-auto">
        <PosGrid />
      </div>
      <div className="px-4">
        <Input
          placeholder="Catatan..."
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className="max-w-md"
        />
      </div>
      <PosFooter />
      <div className="flex justify-end gap-2 px-4 pb-2">
        <PosSaveButton
          isUmum={isUmum}
          creditLimit={customerData ? Number(customerData.creditLimit) : undefined}
          outstandingAr={customerData ? Number(customerData.outstandingAr) : undefined}
          customerName={customerData?.name}
        />
      </div>
      <ProductSearch
        open={searchOpen}
        onOpenChange={setSearchOpen}
        onSelect={handleProductSelect}
      />
    </div>
  );
}
