'use client';

import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { ColumnDef } from '@tanstack/react-table';
import { useAuthStore } from '@/hooks/use-auth';
import { categoriesService, Category } from '@/services/categories.service';
import { CRUDToolbar, FormMode } from '@/components/shared/crud-toolbar';
import { DataTable } from '@/components/shared/data-table';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

const categorySchema = z.object({
  name: z.string().min(1, 'Nama kategori wajib diisi'),
  description: z.string().optional(),
  parentId: z.number().nullable().optional(),
});

type CategoryFormData = z.infer<typeof categorySchema>;

export default function CategoriesPage() {
  const { accessToken } = useAuthStore();
  const [mode, setMode] = useState<FormMode>('view');
  const [loading, setLoading] = useState(false);
  const [categories, setCategories] = useState<Category[]>([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 0 });
  const [searchValue, setSearchValue] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<Category | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm<CategoryFormData>({
    resolver: zodResolver(categorySchema),
  });

  const parentId = watch('parentId');

  useEffect(() => {
    loadCategories();
  }, [pagination.page, searchValue]);

  const loadCategories = async () => {
    try {
      setLoading(true);
      const result = await categoriesService.getCategories(
        { page: pagination.page, limit: pagination.limit, search: searchValue },
        accessToken || undefined,
      );
      setCategories(result.data);
      setPagination((prev) => ({ ...prev, total: result.meta.total, totalPages: result.meta.totalPages }));
    } catch (error: any) {
      toast.error('Gagal memuat data kategori: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleAdd = () => {
    setMode('add');
    setSelectedCategory(null);
    reset({
      name: '',
      description: '',
      parentId: null,
    });
  };

  const handleEdit = () => {
    if (!selectedCategory) return;
    setMode('edit');
    reset({
      name: selectedCategory.name,
      description: selectedCategory.description || '',
      parentId: selectedCategory.parentId ?? null,
    });
  };

  const handleSave = async (data: CategoryFormData) => {
    try {
      setLoading(true);
      if (mode === 'add') {
        await categoriesService.createCategory(data, accessToken || undefined);
        toast.success('Kategori berhasil ditambahkan');
      } else if (mode === 'edit' && selectedCategory) {
        await categoriesService.updateCategory(selectedCategory.id, data, accessToken || undefined);
        toast.success('Kategori berhasil diubah');
      }
      setMode('view');
      loadCategories();
    } catch (error: any) {
      toast.error('Gagal menyimpan kategori: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!selectedCategory) return;
    try {
      setLoading(true);
      await categoriesService.deleteCategory(selectedCategory.id, accessToken || undefined);
      toast.success('Kategori berhasil dihapus');
      setSelectedCategory(null);
      setDeleteDialogOpen(false);
      loadCategories();
    } catch (error: any) {
      toast.error('Gagal menghapus kategori: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleCancel = () => {
    setMode('view');
    setSelectedCategory(null);
    reset();
  };

  const handleRowClick = (category: Category) => {
    if (mode === 'view') {
      setSelectedCategory(category);
      reset({
        name: category.name,
        description: category.description || '',
        parentId: category.parentId ?? null,
      });
    }
  };

  const columns: ColumnDef<Category>[] = [
    {
      accessorKey: 'id',
      header: 'ID',
      cell: ({ row }) => <span className="font-mono text-xs">{row.original.id}</span>,
    },
    {
      accessorKey: 'name',
      header: 'Nama',
      cell: ({ row }) => (
        <span style={{ paddingLeft: row.original.parentId ? 24 : 0 }}>
          {row.original.parentId ? '└ ' : ''}{row.original.name}
        </span>
      ),
    },
    {
      accessorKey: 'description',
      header: 'Keterangan',
      cell: ({ row }) => row.original.description || '-',
    },
    {
      accessorKey: '_count.products',
      header: 'Jumlah Barang',
      cell: ({ row }) => {
        const count = row.original._count?.products || 0;
        return count.toLocaleString('id-ID');
      },
    },
  ];

  return (
    <div className="flex h-full flex-col gap-3 p-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Data Kategori</h1>
      </div>

      {/* Toolbar */}
      <CRUDToolbar
        mode={mode}
        onAdd={handleAdd}
        onEdit={handleEdit}
        onSave={handleSubmit(handleSave)}
        onDelete={() => setDeleteDialogOpen(true)}
        onCancel={handleCancel}
        loading={loading}
        canEdit={!!selectedCategory}
        canDelete={!!selectedCategory}
      />

      {/* Data Grid */}
      <div className="flex-1 overflow-hidden">
        <DataTable
          data={categories}
          columns={columns}
          loading={loading}
          pagination={pagination}
          onPageChange={(page) => setPagination((prev) => ({ ...prev, page }))}
          searchValue={searchValue}
          onSearch={setSearchValue}
          searchPlaceholder="Cari nama kategori..."
          onRowClick={handleRowClick}
          selectedRowId={selectedCategory?.id.toString()}
          getRowId={(row) => row.id.toString()}
          compact
          className="h-[400px]"
        />
      </div>

      {/* Edit Form */}
      <Card className="p-4">
        <h3 className="mb-3 text-sm font-semibold">Detail Kategori</h3>
        <div className="grid grid-cols-2 gap-3">
          {/* Row 1 */}
          <div className="space-y-1">
            <Label htmlFor="name">Nama Kategori *</Label>
            <Input
              id="name"
              {...register('name')}
              disabled={mode === 'view'}
              className={errors.name ? 'border-red-500' : ''}
            />
            {errors.name && <p className="text-xs text-red-500">{errors.name.message}</p>}
          </div>

          <div className="space-y-1">
            <Label htmlFor="description">Keterangan</Label>
            <Input id="description" {...register('description')} disabled={mode === 'view'} />
          </div>

          <div className="space-y-1">
            <Label htmlFor="parentId">Kategori Induk</Label>
            <Select
              value={parentId ? parentId.toString() : 'none'}
              onValueChange={(val) => setValue('parentId', val === 'none' ? null : parseInt(val))}
              disabled={mode === 'view'}
            >
              <SelectTrigger id="parentId">
                <SelectValue placeholder="Tanpa induk" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Tanpa induk</SelectItem>
                {categories
                  .filter((c) => !selectedCategory || c.id !== selectedCategory.id)
                  .map((cat) => (
                    <SelectItem key={cat.id} value={cat.id.toString()}>
                      {cat.name}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>

          {selectedCategory && (
            <div className="space-y-1">
              <Label className="text-muted-foreground">Jumlah Barang</Label>
              <div className="rounded-md bg-muted px-3 py-2 text-sm font-semibold">
                {(selectedCategory._count?.products || 0).toLocaleString('id-ID')} barang
              </div>
            </div>
          )}

          {selectedCategory && (
            <div className="space-y-1">
              <Label className="text-muted-foreground">Jumlah Pelanggan</Label>
              <div className="rounded-md bg-muted px-3 py-2 text-sm font-semibold">
                {(selectedCategory._count?.customers || 0).toLocaleString('id-ID')} pelanggan
              </div>
            </div>
          )}
        </div>
      </Card>

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Hapus Kategori</DialogTitle>
            <DialogDescription>
              Yakin ingin menghapus kategori <strong>{selectedCategory?.name}</strong>?
              {selectedCategory && (selectedCategory._count?.products || 0) > 0 && (
                <span className="block mt-2 text-yellow-600">
                  <strong>Perhatian:</strong> Kategori ini memiliki {selectedCategory._count?.products} barang terkait.
                </span>
              )}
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
    </div>
  );
}
