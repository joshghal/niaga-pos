'use client';

import { useState, useCallback } from 'react';
import { type ColumnDef } from '@tanstack/react-table';
import { Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useRefreshOnFocus } from '@/components/window-manager/window-context';
import { SavingOverlay } from '@/components/shared/saving-overlay';
import { Input } from '@/components/ui/input';
import { DataTable } from '@/components/shared/data-table';
import { ComboboxSearch } from '@/components/shared/combobox-search';
import { useAuthStore } from '@/hooks/use-auth';
import { getServerToday } from '@/lib/server-time';
import { inventoryService } from '@/services/inventory.service';
import { productsService } from '@/services/products.service';

interface OpnameItem {
  productId: string;
  productCode: string;
  productName: string;
  unit: string;
  systemStock: number;
  physicalCount: number;
  variance: number;
}

export default function StockOpnamePage() {
  const accessToken = useAuthStore((s) => s.accessToken);
  const [items, setItems] = useState<OpnameItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const fetchProducts = useCallback(
    async (search: string) => {
      if (!accessToken) return [];
      try {
        const result = await productsService.getProducts({ search }, accessToken);
        return result.data.map((p: any) => ({
          value: p.id,
          label: `${p.code} - ${p.name}`,
        }));
      } catch {
        return [];
      }
    },
    [accessToken],
  );

  const addProduct = useCallback(
    async (productId: string) => {
      if (!accessToken || items.some((i) => i.productId === productId)) return;
      try {
        const product = await productsService.getProduct(productId, accessToken);
        const systemStock = Number(product.stockActual) || 0;
        setItems((prev) => [
          ...prev,
          {
            productId: product.id,
            productCode: product.code,
            productName: product.name,
            unit: product.unit,
            systemStock,
            physicalCount: systemStock,
            variance: 0,
          },
        ]);
      } catch {
        toast.error('Gagal memuat data barang');
      }
    },
    [accessToken, items],
  );

  useRefreshOnFocus(() => {
    // Refresh is not applicable for stock opname as it's a form-based page
    // Users manually add items, so we don't want to clear their work
  });

  const updatePhysicalCount = (index: number, count: number) => {
    setItems((prev) =>
      prev.map((item, i) =>
        i === index
          ? { ...item, physicalCount: count, variance: count - item.systemStock }
          : item,
      ),
    );
  };

  const removeItem = (index: number) => {
    setItems((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async () => {
    if (!accessToken || items.length === 0) return;
    setLoading(true);
    setSaving(true);
    try {
      await inventoryService.submitStockOpname(
        {
          items: items.map((i) => ({
            productId: i.productId,
            physicalCount: i.physicalCount,
          })),
        },
        accessToken,
      );
      toast.success('Stock opname berhasil diproses');
      setItems([]);
    } catch {
      toast.error('Gagal memproses stock opname');
    } finally {
      setLoading(false);
      setSaving(false);
    }
  };

  const columns: ColumnDef<OpnameItem, unknown>[] = [
    { accessorKey: 'productCode', header: 'Kode' },
    { accessorKey: 'productName', header: 'Nama Barang' },
    { accessorKey: 'unit', header: 'Satuan' },
    {
      accessorKey: 'systemStock',
      header: 'Stok Sistem',
      cell: ({ row }) => row.original.systemStock.toLocaleString('id-ID'),
    },
    {
      id: 'physicalCount',
      header: 'Stok Fisik',
      cell: ({ row }) => (
        <Input
          type="number"
          value={row.original.physicalCount}
          onChange={(e) => updatePhysicalCount(row.index, Number(e.target.value))}
          className="h-7 w-24"
          aria-label="Stok Fisik"
        />
      ),
    },
    {
      accessorKey: 'variance',
      header: 'Selisih',
      cell: ({ row }) => {
        const v = row.original.variance;
        const color =
          v > 0 ? 'text-green-600' : v < 0 ? 'text-red-600' : 'text-muted-foreground';
        const sign = v > 0 ? '+' : '';
        return <span className={color}>{sign}{v}</span>;
      },
    },
    {
      id: 'actions',
      header: '',
      cell: ({ row }) => (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => removeItem(row.index)}
          className="h-7 w-7 p-0"
          aria-label="Hapus"
        >
          <Trash2 className="h-3.5 w-3.5 text-destructive" />
        </Button>
      ),
    },
  ];

  return (
    <div className="relative flex h-full flex-col gap-3 p-6">
      {saving && <SavingOverlay message="Menyimpan stock opname..." />}
      <h1 className="text-xl font-bold">Stock Opname</h1>

      <div className="flex items-end gap-3 rounded-md border bg-muted/30 px-3 py-2">
        <div className="w-72">
          <ComboboxSearch
            placeholder="Tambah Barang"
            fetchFn={fetchProducts}
            onChange={addProduct}
          />
        </div>
        <div className="flex-1" />
        <Button
          onClick={handleSubmit}
          disabled={items.length === 0 || loading}
        >
          {loading ? 'Memproses...' : 'Proses Opname'}
        </Button>
      </div>

      <div className="flex-1 min-h-0">
        <DataTable data={items} columns={columns} compact className="h-full" />
      </div>
    </div>
  );
}
