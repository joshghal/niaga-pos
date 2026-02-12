'use client';

import { useState, useEffect, useCallback } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { ColumnDef } from '@tanstack/react-table';
import { useAuthStore } from '@/hooks/use-auth';
import { promotionsService, Promotion } from '@/services/promotions.service';
import { CRUDToolbar, FormMode } from '@/components/shared/crud-toolbar';
import { DataTable } from '@/components/shared/data-table';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { ComboboxSearch } from '@/components/shared/combobox-search';
import { productsService } from '@/services/products.service';
import { useGridHotkeys } from '@/hooks/use-grid-hotkeys';

const promoSchema = z.object({
  promoType: z.string().min(1, 'Tipe promosi wajib dipilih'),
  productId: z.string().optional(),
  discountPct: z.number().optional(),
  fixedPrice: z.number().optional(),
  buyQty: z.number().optional(),
  getQty: z.number().optional(),
  startDate: z.string().min(1, 'Tanggal mulai wajib diisi'),
  endDate: z.string().min(1, 'Tanggal akhir wajib diisi'),
  description: z.string().optional(),
});

type PromoFormData = z.infer<typeof promoSchema>;

const promoTypeLabels: Record<string, string> = {
  percentage_discount: 'Diskon %',
  fixed_price: 'Harga Tetap',
  buy_x_get_y: 'Beli X Gratis Y',
};

export default function PromotionsPage() {
  const { accessToken } = useAuthStore();
  const [mode, setMode] = useState<FormMode>('view');
  const [loading, setLoading] = useState(false);
  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 0 });
  const [searchValue, setSearchValue] = useState('');
  const [selectedPromo, setSelectedPromo] = useState<Promotion | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [productId, setProductId] = useState('');

  // Bulk selection state
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkDialogOpen, setBulkDialogOpen] = useState(false);
  const [bulkFields, setBulkFields] = useState<Record<string, { enabled: boolean; value: any }>>({
    discountPct: { enabled: false, value: 0 },
    isActive: { enabled: false, value: true },
    startDate: { enabled: false, value: '' },
    endDate: { enabled: false, value: '' },
    description: { enabled: false, value: '' },
  });

  // Grid hotkeys state
  const [selectedRowIndex, setSelectedRowIndex] = useState(-1);
  const [activeField, setActiveField] = useState<string | undefined>(undefined);

  const handleGridRowUpdate = useCallback((index: number, field: string, value: any) => {
    setPromotions((prev) => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: value };
      return updated;
    });
  }, []);

  useGridHotkeys({
    data: promotions,
    selectedIndex: selectedRowIndex,
    onUpdateRow: handleGridRowUpdate,
    editableFields: ['discountPct', 'description', 'startDate', 'endDate'],
    activeField,
  });

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm<PromoFormData>({
    resolver: zodResolver(promoSchema),
    defaultValues: {
      promoType: 'percentage_discount',
    },
  });

  const promoType = watch('promoType');

  useEffect(() => {
    loadPromotions();
  }, [pagination.page, searchValue]);

  const loadPromotions = async () => {
    try {
      setLoading(true);
      const result = await promotionsService.getPromotions(
        { page: pagination.page, limit: pagination.limit, search: searchValue },
        accessToken || undefined,
      );
      setPromotions(result.data);
      setPagination((prev) => ({ ...prev, total: result.meta.total, totalPages: result.meta.totalPages }));
    } catch (error: any) {
      toast.error('Gagal memuat data promosi: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const fetchProducts = async (search: string) => {
    if (!accessToken) return [];
    try {
      const result = await productsService.getProducts({ search }, accessToken || undefined);
      return result.data.map((p: any) => ({
        value: p.id,
        label: `${p.code} - ${p.name}`,
      }));
    } catch {
      return [];
    }
  };

  const handleAdd = () => {
    setMode('add');
    setSelectedPromo(null);
    setProductId('');
    reset({
      promoType: 'percentage_discount',
      productId: '',
      discountPct: 0,
      fixedPrice: 0,
      buyQty: 0,
      getQty: 0,
      startDate: new Date().toISOString().slice(0, 10),
      endDate: new Date().toISOString().slice(0, 10),
      description: '',
    });
  };

  const handleEdit = () => {
    if (!selectedPromo) return;
    setMode('edit');
    setProductId(selectedPromo.productId || '');
    reset({
      promoType: selectedPromo.promoType,
      productId: selectedPromo.productId || '',
      discountPct: Number(selectedPromo.discountPct),
      fixedPrice: Number(selectedPromo.fixedPrice),
      buyQty: selectedPromo.buyQty,
      getQty: selectedPromo.getQty,
      startDate: selectedPromo.startDate?.slice(0, 10) || '',
      endDate: selectedPromo.endDate?.slice(0, 10) || '',
      description: selectedPromo.description || '',
    });
  };

  const handleSave = async (data: PromoFormData) => {
    try {
      setLoading(true);
      const payload: any = {
        promoType: data.promoType,
        productId: productId || undefined,
        startDate: data.startDate,
        endDate: data.endDate,
        description: data.description,
      };

      if (data.promoType === 'percentage_discount') {
        payload.discountPct = data.discountPct;
      } else if (data.promoType === 'fixed_price') {
        payload.fixedPrice = data.fixedPrice;
      } else if (data.promoType === 'buy_x_get_y') {
        payload.buyQty = data.buyQty;
        payload.getQty = data.getQty;
      }

      if (mode === 'add') {
        await promotionsService.createPromotion(payload, accessToken || undefined);
        toast.success('Promosi berhasil ditambahkan');
      } else if (mode === 'edit' && selectedPromo) {
        await promotionsService.updatePromotion(selectedPromo.id, payload, accessToken || undefined);
        toast.success('Promosi berhasil diubah');
      }
      setMode('view');
      loadPromotions();
    } catch (error: any) {
      toast.error('Gagal menyimpan promosi: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!selectedPromo) return;
    try {
      setLoading(true);
      await promotionsService.deletePromotion(selectedPromo.id, accessToken || undefined);
      toast.success('Promosi berhasil dihapus');
      setSelectedPromo(null);
      setDeleteDialogOpen(false);
      loadPromotions();
    } catch (error: any) {
      toast.error('Gagal menghapus promosi: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleCancel = () => {
    setMode('view');
    setSelectedPromo(null);
    reset();
  };

  const handleRowClick = (promo: Promotion) => {
    if (mode === 'view') {
      setSelectedPromo(promo);
      setProductId(promo.productId || '');
      const idx = promotions.findIndex((p) => p.id === promo.id);
      setSelectedRowIndex(idx);
      reset({
        promoType: promo.promoType,
        productId: promo.productId || '',
        discountPct: Number(promo.discountPct),
        fixedPrice: Number(promo.fixedPrice),
        buyQty: promo.buyQty,
        getQty: promo.getQty,
        startDate: promo.startDate?.slice(0, 10) || '',
        endDate: promo.endDate?.slice(0, 10) || '',
        description: promo.description || '',
      });
    }
  };

  const handleBulkUpdate = async () => {
    const updates: Record<string, any> = {};
    for (const [key, field] of Object.entries(bulkFields)) {
      if (field.enabled) updates[key] = field.value;
    }
    if (Object.keys(updates).length === 0) {
      toast.error('Pilih minimal satu field untuk diperbarui');
      return;
    }
    try {
      setLoading(true);
      await promotionsService.bulkUpdatePromotions(
        Array.from(selectedIds), updates, accessToken || undefined,
      );
      toast.success(`${selectedIds.size} promosi berhasil diperbarui`);
      setBulkDialogOpen(false);
      setSelectedIds(new Set());
      loadPromotions();
    } catch (error: any) {
      toast.error('Gagal memperbarui: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const toggleBulkField = (field: string, enabled: boolean) => {
    setBulkFields((prev) => ({
      ...prev,
      [field]: { ...prev[field], enabled },
    }));
  };

  const setBulkFieldValue = (field: string, value: any) => {
    setBulkFields((prev) => ({
      ...prev,
      [field]: { ...prev[field], value },
    }));
  };

  const columns: ColumnDef<Promotion>[] = [
    {
      id: 'select',
      header: () => (
        <input
          type="checkbox"
          checked={selectedIds.size === promotions.length && promotions.length > 0}
          onChange={(e) => {
            if (e.target.checked) {
              setSelectedIds(new Set(promotions.map((p) => p.id)));
            } else {
              setSelectedIds(new Set());
            }
          }}
          aria-label="Pilih semua"
        />
      ),
      cell: ({ row }) => (
        <input
          type="checkbox"
          checked={selectedIds.has(row.original.id)}
          onChange={(e) => {
            const newSet = new Set(selectedIds);
            if (e.target.checked) newSet.add(row.original.id);
            else newSet.delete(row.original.id);
            setSelectedIds(newSet);
          }}
          onClick={(e) => e.stopPropagation()}
          aria-label={`Pilih ${row.original.description || row.original.id}`}
        />
      ),
      enableSorting: false,
    },
    {
      accessorKey: 'promoType',
      header: 'Tipe',
      cell: ({ row }) => (
        <Badge variant="outline">
          {promoTypeLabels[row.original.promoType] || row.original.promoType}
        </Badge>
      ),
    },
    {
      id: 'target',
      header: 'Produk / Kategori',
      cell: ({ row }) => {
        const p = row.original;
        if (p.product) return `${p.product.code} - ${p.product.name}`;
        if (p.category) return `[Kategori] ${p.category.name}`;
        return '-';
      },
    },
    {
      id: 'value',
      header: 'Nilai',
      cell: ({ row }) => {
        const p = row.original;
        if (p.promoType === 'percentage_discount') return `${Number(p.discountPct)}%`;
        if (p.promoType === 'fixed_price') return `Rp ${Number(p.fixedPrice).toLocaleString('id-ID')}`;
        if (p.promoType === 'buy_x_get_y') return `Beli ${p.buyQty} Gratis ${p.getQty}`;
        return '-';
      },
    },
    {
      accessorKey: 'startDate',
      header: 'Mulai',
      cell: ({ row }) => new Date(row.original.startDate).toLocaleDateString('id-ID'),
    },
    {
      accessorKey: 'endDate',
      header: 'Akhir',
      cell: ({ row }) => new Date(row.original.endDate).toLocaleDateString('id-ID'),
    },
    {
      accessorKey: 'isActive',
      header: 'Status',
      cell: ({ row }) => (
        <Badge variant={row.original.isActive ? 'default' : 'secondary'}>
          {row.original.isActive ? 'Aktif' : 'Nonaktif'}
        </Badge>
      ),
    },
    {
      accessorKey: 'description',
      header: 'Keterangan',
      cell: ({ row }) => row.original.description || '-',
    },
  ];

  return (
    <div className="flex h-full flex-col gap-3 p-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Promosi</h1>
      </div>

      <CRUDToolbar
        mode={mode}
        onAdd={handleAdd}
        onEdit={handleEdit}
        onSave={handleSubmit(handleSave)}
        onDelete={() => setDeleteDialogOpen(true)}
        onCancel={handleCancel}
        loading={loading}
        canEdit={!!selectedPromo}
        canDelete={!!selectedPromo}
      />

      {selectedIds.size > 0 && (
        <div className="flex items-center gap-2 rounded-md bg-muted p-2 text-sm">
          <span>{selectedIds.size} promosi dipilih</span>
          <Button size="sm" variant="outline" onClick={() => setBulkDialogOpen(true)}>
            Terapkan ke Terpilih
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setSelectedIds(new Set())}>
            Batal
          </Button>
        </div>
      )}

      <div className="flex-1 overflow-hidden">
        <DataTable
          data={promotions}
          columns={columns}
          loading={loading}
          pagination={pagination}
          onPageChange={(page) => setPagination((prev) => ({ ...prev, page }))}
          searchValue={searchValue}
          onSearch={setSearchValue}
          searchPlaceholder="Cari promosi..."
          onRowClick={handleRowClick}
          selectedRowId={selectedPromo?.id}
          getRowId={(row) => row.id}
          compact
          className="h-[400px]"
        />
      </div>

      <Card className="p-4">
        <h3 className="mb-3 text-sm font-semibold">Detail Promosi</h3>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <Label>Tipe Promosi *</Label>
            <Select
              value={promoType}
              onValueChange={(val) => setValue('promoType', val)}
              disabled={mode === 'view'}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="percentage_discount">Diskon %</SelectItem>
                <SelectItem value="fixed_price">Harga Tetap</SelectItem>
                <SelectItem value="buy_x_get_y">Beli X Gratis Y</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <Label>Produk</Label>
            <ComboboxSearch
              placeholder="Pilih Produk"
              fetchFn={fetchProducts}
              onChange={setProductId}
              value={productId}
            />
          </div>

          {promoType === 'percentage_discount' && (
            <div className="space-y-1">
              <Label>Diskon (%)</Label>
              <Input
                type="number"
                {...register('discountPct', { valueAsNumber: true })}
                disabled={mode === 'view'}
                onFocus={() => setActiveField('discountPct')}
                onBlur={() => setActiveField(undefined)}
              />
            </div>
          )}

          {promoType === 'fixed_price' && (
            <div className="space-y-1">
              <Label>Harga Tetap (Rp)</Label>
              <Input
                type="number"
                {...register('fixedPrice', { valueAsNumber: true })}
                disabled={mode === 'view'}
              />
            </div>
          )}

          {promoType === 'buy_x_get_y' && (
            <>
              <div className="space-y-1">
                <Label>Beli (qty)</Label>
                <Input
                  type="number"
                  {...register('buyQty', { valueAsNumber: true })}
                  disabled={mode === 'view'}
                />
              </div>
              <div className="space-y-1">
                <Label>Gratis (qty)</Label>
                <Input
                  type="number"
                  {...register('getQty', { valueAsNumber: true })}
                  disabled={mode === 'view'}
                />
              </div>
            </>
          )}

          <div className="space-y-1">
            <Label>Tanggal Mulai *</Label>
            <Input
              type="date"
              {...register('startDate')}
              disabled={mode === 'view'}
              className={errors.startDate ? 'border-red-500' : ''}
              onFocus={() => setActiveField('startDate')}
              onBlur={() => setActiveField(undefined)}
            />
          </div>

          <div className="space-y-1">
            <Label>Tanggal Akhir *</Label>
            <Input
              type="date"
              {...register('endDate')}
              disabled={mode === 'view'}
              className={errors.endDate ? 'border-red-500' : ''}
              onFocus={() => setActiveField('endDate')}
              onBlur={() => setActiveField(undefined)}
            />
          </div>

          <div className="col-span-2 space-y-1">
            <Label>Keterangan</Label>
            <Input
              {...register('description')}
              disabled={mode === 'view'}
              onFocus={() => setActiveField('description')}
              onBlur={() => setActiveField(undefined)}
            />
          </div>
        </div>
      </Card>

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Hapus Promosi</DialogTitle>
            <DialogDescription>
              Yakin ingin menghapus promosi ini?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteDialogOpen(false)}>
              Batal
            </Button>
            <Button variant="destructive" onClick={handleDelete} disabled={loading}>
              {loading ? 'Menghapus...' : 'Hapus'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bulk Update Dialog */}
      <Dialog open={bulkDialogOpen} onOpenChange={setBulkDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Update Massal</DialogTitle>
            <DialogDescription>
              Perbarui {selectedIds.size} promosi yang dipilih. Centang field yang ingin diubah.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="flex items-center gap-3">
              <input
                type="checkbox"
                checked={bulkFields.discountPct.enabled}
                onChange={(e) => toggleBulkField('discountPct', e.target.checked)}
                id="bulk-discountPct"
              />
              <Label htmlFor="bulk-discountPct" className="min-w-[120px]">Diskon (%)</Label>
              <Input
                type="number"
                value={bulkFields.discountPct.value}
                onChange={(e) => setBulkFieldValue('discountPct', Number(e.target.value))}
                disabled={!bulkFields.discountPct.enabled}
                className="flex-1"
              />
            </div>
            <div className="flex items-center gap-3">
              <input
                type="checkbox"
                checked={bulkFields.isActive.enabled}
                onChange={(e) => toggleBulkField('isActive', e.target.checked)}
                id="bulk-isActive"
              />
              <Label htmlFor="bulk-isActive" className="min-w-[120px]">Status Aktif</Label>
              <Select
                value={bulkFields.isActive.value ? 'true' : 'false'}
                onValueChange={(val) => setBulkFieldValue('isActive', val === 'true')}
                disabled={!bulkFields.isActive.enabled}
              >
                <SelectTrigger className="flex-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="true">Aktif</SelectItem>
                  <SelectItem value="false">Nonaktif</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-3">
              <input
                type="checkbox"
                checked={bulkFields.startDate.enabled}
                onChange={(e) => toggleBulkField('startDate', e.target.checked)}
                id="bulk-startDate"
              />
              <Label htmlFor="bulk-startDate" className="min-w-[120px]">Tanggal Mulai</Label>
              <Input
                type="date"
                value={bulkFields.startDate.value}
                onChange={(e) => setBulkFieldValue('startDate', e.target.value)}
                disabled={!bulkFields.startDate.enabled}
                className="flex-1"
              />
            </div>
            <div className="flex items-center gap-3">
              <input
                type="checkbox"
                checked={bulkFields.endDate.enabled}
                onChange={(e) => toggleBulkField('endDate', e.target.checked)}
                id="bulk-endDate"
              />
              <Label htmlFor="bulk-endDate" className="min-w-[120px]">Tanggal Akhir</Label>
              <Input
                type="date"
                value={bulkFields.endDate.value}
                onChange={(e) => setBulkFieldValue('endDate', e.target.value)}
                disabled={!bulkFields.endDate.enabled}
                className="flex-1"
              />
            </div>
            <div className="flex items-center gap-3">
              <input
                type="checkbox"
                checked={bulkFields.description.enabled}
                onChange={(e) => toggleBulkField('description', e.target.checked)}
                id="bulk-description"
              />
              <Label htmlFor="bulk-description" className="min-w-[120px]">Keterangan</Label>
              <Input
                value={bulkFields.description.value}
                onChange={(e) => setBulkFieldValue('description', e.target.value)}
                disabled={!bulkFields.description.enabled}
                className="flex-1"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBulkDialogOpen(false)}>
              Batal
            </Button>
            <Button onClick={handleBulkUpdate} disabled={loading}>
              {loading ? 'Memperbarui...' : 'Terapkan'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
