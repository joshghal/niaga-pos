'use client';

import { useState, useEffect } from 'react';
import { ColumnDef } from '@tanstack/react-table';
import { Plus } from 'lucide-react';
import { toast } from 'sonner';
import { DataTable } from '@/components/shared/data-table';
import { ComboboxSearch } from '@/components/shared/combobox-search';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { useAuthStore } from '@/hooks/use-auth';
import { useHotkeys } from '@/hooks/use-hotkeys';
import { inventoryService } from '@/services/inventory.service';
import { productsService } from '@/services/products.service';

interface Adjustment {
  id: string;
  adjustmentDate: string;
  product?: { code: string; name: string };
  quantity: number;
  reason: string;
  operator?: { fullName: string };
}

export default function AdjustmentsPage() {
  const accessToken = useAuthStore((state) => state.accessToken);
  const user = useAuthStore((state) => state.user);
  const [adjustments, setAdjustments] = useState<Adjustment[]>([]);
  const [loading, setLoading] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);

  // Form state
  const [formData, setFormData] = useState({
    productId: '',
    quantity: '',
    reason: '',
  });

  useHotkeys({
    f2: () => handleAdd(),
    escape: () => dialogOpen ? setDialogOpen(false) : false,
  });

  const columns: ColumnDef<Adjustment>[] = [
    {
      accessorKey: 'adjustmentDate',
      header: 'Tanggal',
      cell: ({ row }) => new Date(row.original.adjustmentDate).toLocaleDateString('id-ID'),
    },
    {
      accessorKey: 'product',
      header: 'Kode Barang',
      cell: ({ row }) => row.original.product?.code || '-',
    },
    {
      accessorKey: 'product',
      header: 'Nama Barang',
      cell: ({ row }) => row.original.product?.name || '-',
    },
    {
      accessorKey: 'quantity',
      header: 'Qty (+/-)',
      cell: ({ row }) => {
        const qty = row.original.quantity;
        const sign = qty > 0 ? '+' : '';
        return `${sign}${qty}`;
      },
    },
    {
      accessorKey: 'reason',
      header: 'Alasan',
    },
    {
      accessorKey: 'operator',
      header: 'Operator',
      cell: ({ row }) => row.original.operator?.fullName || '-',
    },
  ];

  const loadData = async () => {
    if (!accessToken) return;

    setLoading(true);
    try {
      const result = await inventoryService.getAdjustments(undefined, accessToken || undefined);
      setAdjustments(result.data);
    } catch (error) {
      toast.error('Gagal memuat data penyesuaian stok');
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [accessToken]);

  const fetchProducts = async (search: string) => {
    if (!accessToken) return [];
    try {
      const result = await productsService.getProducts({ search }, accessToken || undefined);
      return result.data.map((p: any) => ({
        value: p.id,
        label: `${p.code} - ${p.name}`,
      }));
    } catch (error) {
      console.error(error);
      return [];
    }
  };

  const handleAdd = () => {
    setFormData({
      productId: '',
      quantity: '',
      reason: '',
    });
    setDialogOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken) return;

    try {
      await inventoryService.createAdjustment({
        adjustmentDate: new Date().toISOString().slice(0, 10),
        productId: formData.productId,
        quantity: Number(formData.quantity),
        reason: formData.reason,
      }, accessToken || undefined);

      toast.success('Penyesuaian stok berhasil disimpan');
      setDialogOpen(false);
      loadData();
    } catch (error) {
      toast.error('Gagal menyimpan penyesuaian stok');
      console.error(error);
    }
  };

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Penyesuaian Stok / Stock Adjustments</h1>
      </div>

      {/* Add Button */}
      <Button onClick={handleAdd}>
        <Plus className="mr-2 h-4 w-4" />
        Tambah Penyesuaian (F2)
      </Button>

      {/* Adjustments Grid */}
      <DataTable
        columns={columns}
        data={adjustments}
        loading={loading}
      />

      {/* Add Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Tambah Penyesuaian Stok</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <Label htmlFor="product">Barang</Label>
              <ComboboxSearch
                placeholder="Pilih Barang"
                fetchFn={fetchProducts}
                onChange={(value) => setFormData({ ...formData, productId: value })}
                value={formData.productId}
              />
            </div>

            <div>
              <Label htmlFor="quantity">Quantity (gunakan minus untuk pengurangan)</Label>
              <Input
                id="quantity"
                type="number"
                value={formData.quantity}
                onChange={(e) => setFormData({ ...formData, quantity: e.target.value })}
                required
                placeholder="Contoh: 10 atau -5"
              />
            </div>

            <div>
              <Label htmlFor="reason">Alasan</Label>
              <Input
                id="reason"
                value={formData.reason}
                onChange={(e) => setFormData({ ...formData, reason: e.target.value })}
                required
              />
            </div>

            <Button type="submit" className="w-full" disabled={!formData.productId}>
              Simpan
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
