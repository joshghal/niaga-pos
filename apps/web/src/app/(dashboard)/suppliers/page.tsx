'use client';

import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { ColumnDef } from '@tanstack/react-table';
import { useAuthStore } from '@/hooks/use-auth';
import { suppliersService, Supplier } from '@/services/suppliers.service';
import { CRUDToolbar, FormMode } from '@/components/shared/crud-toolbar';
import { DataTable } from '@/components/shared/data-table';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

const supplierSchema = z.object({
  code: z.string().min(1, 'Kode supplier wajib diisi'),
  name: z.string().min(1, 'Nama supplier wajib diisi'),
  address: z.string().min(1, 'Alamat wajib diisi'),
  phone: z.string().min(1, 'Telepon wajib diisi'),
  contactPerson: z.string().optional(),
});

type SupplierFormData = z.infer<typeof supplierSchema>;

export default function SuppliersPage() {
  const { accessToken } = useAuthStore();
  const [mode, setMode] = useState<FormMode>('view');
  const [loading, setLoading] = useState(false);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 0 });
  const [searchValue, setSearchValue] = useState('');
  const [selectedSupplier, setSelectedSupplier] = useState<Supplier | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [purchaseHistory, setPurchaseHistory] = useState<any[]>([]);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<SupplierFormData>({
    resolver: zodResolver(supplierSchema),
  });

  useEffect(() => {
    loadSuppliers();
  }, [pagination.page, searchValue]);

  const loadSuppliers = async () => {
    try {
      setLoading(true);
      const result = await suppliersService.getSuppliers(
        { page: pagination.page, limit: pagination.limit, search: searchValue },
        accessToken || undefined,
      );
      setSuppliers(result.data);
      setPagination((prev) => ({ ...prev, total: result.meta.total, totalPages: result.meta.totalPages }));
    } catch (error: any) {
      toast.error('Gagal memuat data supplier: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const loadPurchaseHistory = async (supplierId: string) => {
    try {
      const result = await suppliersService.getPurchaseHistory(supplierId, { page: 1, limit: 20 }, accessToken || undefined);
      setPurchaseHistory(result.data || []);
    } catch {
      setPurchaseHistory([]);
    }
  };

  const handleAdd = () => {
    setMode('add');
    setSelectedSupplier(null);
    setPurchaseHistory([]);
    reset({
      code: '',
      name: '',
      address: '',
      phone: '',
      contactPerson: '',
    });
  };

  const handleEdit = () => {
    if (!selectedSupplier) return;
    setMode('edit');
    reset({
      code: selectedSupplier.code,
      name: selectedSupplier.name,
      address: selectedSupplier.address,
      phone: selectedSupplier.phone,
      contactPerson: selectedSupplier.contactPerson || '',
    });
  };

  const handleSave = async (data: SupplierFormData) => {
    try {
      setLoading(true);
      if (mode === 'add') {
        await suppliersService.createSupplier(data, accessToken || undefined);
        toast.success('Supplier berhasil ditambahkan');
      } else if (mode === 'edit' && selectedSupplier) {
        await suppliersService.updateSupplier(selectedSupplier.id, data, accessToken || undefined);
        toast.success('Supplier berhasil diubah');
      }
      setMode('view');
      loadSuppliers();
    } catch (error: any) {
      toast.error('Gagal menyimpan supplier: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!selectedSupplier) return;
    try {
      setLoading(true);
      await suppliersService.deleteSupplier(selectedSupplier.id, accessToken || undefined);
      toast.success('Supplier berhasil dihapus');
      setSelectedSupplier(null);
      setDeleteDialogOpen(false);
      loadSuppliers();
    } catch (error: any) {
      toast.error('Gagal menghapus supplier: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleCancel = () => {
    setMode('view');
    setSelectedSupplier(null);
    reset();
  };

  const handleRowClick = (supplier: Supplier) => {
    if (mode === 'view') {
      setSelectedSupplier(supplier);
      reset({
        code: supplier.code,
        name: supplier.name,
        address: supplier.address,
        phone: supplier.phone,
        contactPerson: supplier.contactPerson || '',
      });
      loadPurchaseHistory(supplier.id);
    }
  };

  const columns: ColumnDef<Supplier>[] = [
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
      cell: ({ row }) => <span className="truncate max-w-[250px]">{row.original.address}</span>,
    },
    {
      accessorKey: 'phone',
      header: 'Telepon',
    },
    {
      accessorKey: 'contactPerson',
      header: 'Contact Person',
      cell: ({ row }) => row.original.contactPerson || '-',
    },
    {
      accessorKey: 'outstandingAp',
      header: 'Saldo Hutang',
      cell: ({ row }) => Number(row.original.outstandingAp).toLocaleString('id-ID'),
    },
  ];

  return (
    <div className="flex h-full flex-col gap-3 p-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Data Supplier</h1>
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
        canEdit={!!selectedSupplier}
        canDelete={!!selectedSupplier}
      />

      {/* Data Grid */}
      <div className="flex-1 overflow-hidden">
        <DataTable
          data={suppliers}
          columns={columns}
          loading={loading}
          pagination={pagination}
          onPageChange={(page) => setPagination((prev) => ({ ...prev, page }))}
          searchValue={searchValue}
          onSearch={setSearchValue}
          searchPlaceholder="Cari kode, nama, atau telepon..."
          onRowClick={handleRowClick}
          selectedRowId={selectedSupplier?.id}
          getRowId={(row) => row.id}
          compact
          className="h-[350px]"
        />
      </div>

      {/* Edit Form */}
      <Card className="p-4">
        <Tabs defaultValue="detail" className="w-full">
          <TabsList>
            <TabsTrigger value="detail">Detail Supplier</TabsTrigger>
            <TabsTrigger value="purchases" disabled={!selectedSupplier}>
              Riwayat Pembelian ({purchaseHistory.length})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="detail" className="space-y-4">
            <div className="grid grid-cols-3 gap-3">
              {/* Row 1 */}
              <div className="space-y-1">
                <Label htmlFor="code">Kode Supplier *</Label>
                <Input
                  id="code"
                  {...register('code')}
                  disabled={mode === 'view'}
                  className={errors.code ? 'border-red-500' : ''}
                />
                {errors.code && <p className="text-xs text-red-500">{errors.code.message}</p>}
              </div>

              <div className="col-span-2 space-y-1">
                <Label htmlFor="name">Nama Supplier *</Label>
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
                <Label htmlFor="address">Alamat *</Label>
                <Input
                  id="address"
                  {...register('address')}
                  disabled={mode === 'view'}
                  className={errors.address ? 'border-red-500' : ''}
                />
                {errors.address && <p className="text-xs text-red-500">{errors.address.message}</p>}
              </div>

              <div className="space-y-1">
                <Label htmlFor="phone">Telepon *</Label>
                <Input
                  id="phone"
                  {...register('phone')}
                  disabled={mode === 'view'}
                  className={errors.phone ? 'border-red-500' : ''}
                />
                {errors.phone && <p className="text-xs text-red-500">{errors.phone.message}</p>}
              </div>

              {/* Row 3 */}
              <div className="space-y-1">
                <Label htmlFor="contactPerson">Contact Person</Label>
                <Input id="contactPerson" {...register('contactPerson')} disabled={mode === 'view'} />
              </div>

              {selectedSupplier && (
                <div className="space-y-1">
                  <Label className="text-muted-foreground">Saldo Hutang</Label>
                  <div className="rounded-md bg-muted px-3 py-2 text-sm font-semibold">
                    Rp {Number(selectedSupplier.outstandingAp).toLocaleString('id-ID')}
                  </div>
                </div>
              )}
            </div>
          </TabsContent>

          <TabsContent value="purchases" className="space-y-3">
            {purchaseHistory.length === 0 ? (
              <p className="text-sm text-muted-foreground">Belum ada riwayat pembelian</p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b">
                    <th className="py-2 text-left">Tanggal</th>
                    <th className="py-2 text-left">No Faktur</th>
                    <th className="py-2 text-left">Tipe</th>
                    <th className="py-2 text-left">Total</th>
                    <th className="py-2 text-left">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {purchaseHistory.map((p: any, idx: number) => (
                    <tr key={idx} className="border-b">
                      <td className="py-2">{p.purchaseDate ? new Date(p.purchaseDate).toLocaleDateString('id-ID') : '-'}</td>
                      <td className="py-2 font-mono text-xs">{p.invoiceNumber || '-'}</td>
                      <td className="py-2">{p.purchaseType || '-'}</td>
                      <td className="py-2">{Number(p.total || 0).toLocaleString('id-ID')}</td>
                      <td className="py-2">{p.settlement === 'lunas' ? 'Lunas' : 'Belum Lunas'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </TabsContent>
        </Tabs>
      </Card>

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Hapus Supplier</DialogTitle>
            <DialogDescription>
              Yakin ingin menghapus supplier <strong>{selectedSupplier?.name}</strong>? Tindakan ini tidak dapat dibatalkan.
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
