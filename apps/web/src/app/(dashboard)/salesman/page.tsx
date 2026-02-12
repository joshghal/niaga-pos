'use client';

import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { ColumnDef } from '@tanstack/react-table';
import { useAuthStore } from '@/hooks/use-auth';
import { salesmanService, Salesman, CommissionSummary } from '@/services/salesman.service';
import { CRUDToolbar, FormMode } from '@/components/shared/crud-toolbar';
import { DataTable } from '@/components/shared/data-table';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

const salesmanSchema = z.object({
  code: z.string().min(1, 'Kode salesman wajib diisi'),
  name: z.string().min(1, 'Nama salesman wajib diisi'),
  address: z.string().optional(),
  phone: z.string().optional(),
  commissionRate: z.string().min(1, 'Komisi wajib diisi'),
});

type SalesmanFormData = z.infer<typeof salesmanSchema>;

export default function SalesmanPage() {
  const { accessToken } = useAuthStore();
  const [mode, setMode] = useState<FormMode>('view');
  const [loading, setLoading] = useState(false);
  const [salesman, setSalesman] = useState<Salesman[]>([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 0 });
  const [searchValue, setSearchValue] = useState('');
  const [selectedSalesman, setSelectedSalesman] = useState<Salesman | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [commissionSummary, setCommissionSummary] = useState<CommissionSummary | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<SalesmanFormData>({
    resolver: zodResolver(salesmanSchema),
  });

  useEffect(() => {
    loadSalesman();
  }, [pagination.page, searchValue]);

  const loadSalesman = async () => {
    try {
      setLoading(true);
      const result = await salesmanService.getSalesman(
        { page: pagination.page, limit: pagination.limit, search: searchValue },
        accessToken || undefined,
      );
      setSalesman(result.data);
      setPagination((prev) => ({ ...prev, total: result.meta.total, totalPages: result.meta.totalPages }));
    } catch (error: any) {
      toast.error('Gagal memuat data salesman: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const loadCommissionSummary = async (salesmanId: string) => {
    try {
      const summary = await salesmanService.getCommissionSummary(salesmanId, accessToken || undefined);
      setCommissionSummary(summary);
    } catch {
      setCommissionSummary(null);
    }
  };

  const handleAdd = () => {
    setMode('add');
    setSelectedSalesman(null);
    setCommissionSummary(null);
    reset({
      code: '',
      name: '',
      address: '',
      phone: '',
      commissionRate: '',
    });
  };

  const handleEdit = () => {
    if (!selectedSalesman) return;
    setMode('edit');
    reset({
      code: selectedSalesman.code,
      name: selectedSalesman.name,
      address: selectedSalesman.address || '',
      phone: selectedSalesman.phone || '',
      commissionRate: selectedSalesman.commissionRate,
    });
  };

  const handleSave = async (data: SalesmanFormData) => {
    try {
      setLoading(true);
      if (mode === 'add') {
        await salesmanService.createSalesman(data, accessToken || undefined);
        toast.success('Salesman berhasil ditambahkan');
      } else if (mode === 'edit' && selectedSalesman) {
        await salesmanService.updateSalesman(selectedSalesman.id, data, accessToken || undefined);
        toast.success('Salesman berhasil diubah');
      }
      setMode('view');
      loadSalesman();
    } catch (error: any) {
      toast.error('Gagal menyimpan salesman: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!selectedSalesman) return;

    // Protect UMUM salesman (code="0000")
    if (selectedSalesman.code === '0000') {
      toast.error('Salesman UMUM tidak dapat dihapus');
      setDeleteDialogOpen(false);
      return;
    }

    try {
      setLoading(true);
      await salesmanService.deleteSalesman(selectedSalesman.id, accessToken || undefined);
      toast.success('Salesman berhasil dihapus');
      setSelectedSalesman(null);
      setDeleteDialogOpen(false);
      loadSalesman();
    } catch (error: any) {
      toast.error('Gagal menghapus salesman: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleCancel = () => {
    setMode('view');
    setSelectedSalesman(null);
    reset();
  };

  const handleRowClick = (salesman: Salesman) => {
    if (mode === 'view') {
      setSelectedSalesman(salesman);
      reset({
        code: salesman.code,
        name: salesman.name,
        address: salesman.address || '',
        phone: salesman.phone || '',
        commissionRate: salesman.commissionRate,
      });
      loadCommissionSummary(salesman.id);
    }
  };

  const columns: ColumnDef<Salesman>[] = [
    {
      accessorKey: 'code',
      header: 'Kode',
      cell: ({ row }) => <span className="font-mono text-xs">{row.original.code}</span>,
    },
    {
      accessorKey: 'name',
      header: 'Nama',
    },
    {
      accessorKey: 'address',
      header: 'Alamat',
      cell: ({ row }) => row.original.address || '-',
    },
    {
      accessorKey: 'phone',
      header: 'Telepon',
      cell: ({ row }) => row.original.phone || '-',
    },
    {
      accessorKey: 'commissionRate',
      header: 'Komisi (%)',
      cell: ({ row }) => Number(row.original.commissionRate).toLocaleString('id-ID'),
    },
    {
      accessorKey: 'isActive',
      header: 'Status',
      cell: ({ row }) => (row.original.isActive ? 'Aktif' : 'Non-Aktif'),
    },
  ];

  return (
    <div className="flex h-full flex-col gap-3 p-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Data Salesman</h1>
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
        canEdit={!!selectedSalesman}
        canDelete={!!selectedSalesman && selectedSalesman.code !== '0000'}
      />

      {/* Data Grid */}
      <div className="flex-1 overflow-hidden">
        <DataTable
          data={salesman}
          columns={columns}
          loading={loading}
          pagination={pagination}
          onPageChange={(page) => setPagination((prev) => ({ ...prev, page }))}
          searchValue={searchValue}
          onSearch={setSearchValue}
          searchPlaceholder="Cari kode, nama, atau telepon..."
          onRowClick={handleRowClick}
          selectedRowId={selectedSalesman?.id}
          getRowId={(row) => row.id}
          compact
          className="h-[350px]"
        />
      </div>

      {/* Edit Form */}
      <Card className="p-4">
        <h3 className="mb-3 text-sm font-semibold">Detail Salesman</h3>
        <div className="grid grid-cols-3 gap-3">
          {/* Row 1 */}
          <div className="space-y-1">
            <Label htmlFor="code">Kode Salesman *</Label>
            <Input
              id="code"
              {...register('code')}
              disabled={mode === 'view' || (mode === 'edit' && selectedSalesman?.code === '0000')}
              className={errors.code ? 'border-red-500' : ''}
            />
            {errors.code && <p className="text-xs text-red-500">{errors.code.message}</p>}
          </div>

          <div className="col-span-2 space-y-1">
            <Label htmlFor="name">Nama Salesman *</Label>
            <Input
              id="name"
              {...register('name')}
              disabled={mode === 'view'}
              className={errors.name ? 'border-red-500' : ''}
            />
            {errors.name && <p className="text-xs text-red-500">{errors.name.message}</p>}
          </div>

          {/* Row 2 */}
          <div className="col-span-2 space-y-1">
            <Label htmlFor="address">Alamat</Label>
            <Input id="address" {...register('address')} disabled={mode === 'view'} />
          </div>

          <div className="space-y-1">
            <Label htmlFor="phone">Telepon</Label>
            <Input id="phone" {...register('phone')} disabled={mode === 'view'} />
          </div>

          {/* Row 3 */}
          <div className="space-y-1">
            <Label htmlFor="commissionRate">Komisi (%) *</Label>
            <Input
              id="commissionRate"
              {...register('commissionRate')}
              disabled={mode === 'view'}
              className={errors.commissionRate ? 'border-red-500' : ''}
            />
            {errors.commissionRate && <p className="text-xs text-red-500">{errors.commissionRate.message}</p>}
          </div>
        </div>

        {selectedSalesman?.code === '0000' && (
          <div className="mt-3 rounded-md bg-yellow-50 border border-yellow-200 p-2">
            <p className="text-xs text-yellow-800">
              <strong>Catatan:</strong> Salesman UMUM (0000) tidak dapat dihapus atau diubah kodenya.
            </p>
          </div>
        )}

        {selectedSalesman && (
          <div className="mt-4 border-t pt-3">
            <h4 className="text-sm font-semibold mb-2">Ringkasan Komisi</h4>
            <div className="grid grid-cols-4 gap-3">
              <div className="space-y-1">
                <Label className="text-muted-foreground text-xs">Rate Komisi</Label>
                <div className="rounded-md bg-muted px-3 py-2 text-sm font-semibold">
                  {Number(selectedSalesman.commissionRate)}%
                </div>
              </div>
              {commissionSummary ? (
                <>
                  <div className="space-y-1">
                    <Label className="text-muted-foreground text-xs">Total Penjualan</Label>
                    <div className="rounded-md bg-muted px-3 py-2 text-sm font-semibold">
                      Rp {Number(commissionSummary.totalSales).toLocaleString('id-ID')}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-muted-foreground text-xs">Total Komisi</Label>
                    <div className="rounded-md bg-muted px-3 py-2 text-sm font-semibold">
                      Rp {Number(commissionSummary.totalCommission).toLocaleString('id-ID')}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-muted-foreground text-xs">Sisa Komisi</Label>
                    <div className="rounded-md bg-muted px-3 py-2 text-sm font-semibold">
                      Rp {Number(commissionSummary.remaining).toLocaleString('id-ID')}
                    </div>
                  </div>
                </>
              ) : (
                <div className="col-span-3 flex items-center text-sm text-muted-foreground">
                  Komisi dihitung dari rate x total penjualan salesman
                </div>
              )}
            </div>
          </div>
        )}
      </Card>

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Hapus Salesman</DialogTitle>
            <DialogDescription>
              Yakin ingin menghapus salesman <strong>{selectedSalesman?.name}</strong>? Tindakan ini tidak dapat dibatalkan.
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
