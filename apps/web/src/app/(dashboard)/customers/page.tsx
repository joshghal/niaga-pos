'use client';

import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { ColumnDef } from '@tanstack/react-table';
import { useAuthStore } from '@/hooks/use-auth';
import { customersService, Customer, CustomerTransaction } from '@/services/customers.service';
import { categoriesService, Category } from '@/services/categories.service';
import { CRUDToolbar, FormMode } from '@/components/shared/crud-toolbar';
import { DataTable } from '@/components/shared/data-table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

const customerSchema = z.object({
  code: z.string().min(1, 'Kode pelanggan wajib diisi'),
  name: z.string().min(1, 'Nama pelanggan wajib diisi'),
  address: z.string().min(1, 'Alamat wajib diisi'),
  phone: z.string().min(1, 'Telepon wajib diisi'),
  priceType: z.number().min(1).max(4),
  defaultDiscount: z.number().min(0).max(100),
  creditLimit: z.string().optional(),
  categoryId: z.number().optional(),
  isBranch: z.boolean().optional(),
  excludePoints: z.boolean().optional(),
});

type CustomerFormData = z.infer<typeof customerSchema>;

export default function CustomersPage() {
  const { accessToken } = useAuthStore();
  const [mode, setMode] = useState<FormMode>('view');
  const [loading, setLoading] = useState(false);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 0 });
  const [searchValue, setSearchValue] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [transactions, setTransactions] = useState<CustomerTransaction[]>([]);
  const [transactionsPagination, setTransactionsPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 0 });
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm<CustomerFormData>({
    resolver: zodResolver(customerSchema),
    defaultValues: {
      priceType: 1,
      defaultDiscount: 0,
      isBranch: false,
      excludePoints: false,
    },
  });

  const priceType = watch('priceType');
  const categoryId = watch('categoryId');
  const isBranch = watch('isBranch');
  const excludePoints = watch('excludePoints');

  useEffect(() => {
    loadCustomers();
    loadCategories();
  }, [pagination.page, searchValue]);

  useEffect(() => {
    if (selectedCustomer) {
      loadTransactions(selectedCustomer.id);
    }
  }, [selectedCustomer, transactionsPagination.page]);

  const loadCustomers = async () => {
    try {
      setLoading(true);
      const result = await customersService.getCustomers(
        { page: pagination.page, limit: pagination.limit, search: searchValue },
        accessToken || undefined,
      );
      setCustomers(result.data);
      setPagination((prev) => ({ ...prev, total: result.meta.total, totalPages: result.meta.totalPages }));
    } catch (error: any) {
      toast.error('Gagal memuat data pelanggan: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const loadCategories = async () => {
    try {
      const result = await categoriesService.getCategories({ page: 1, limit: 100 }, accessToken || undefined);
      setCategories(result.data);
    } catch (error) {
      // Silent fail
    }
  };

  const loadTransactions = async (customerId: string) => {
    try {
      const result = await customersService.getTransactions(
        customerId,
        { page: transactionsPagination.page, limit: transactionsPagination.limit },
        accessToken || undefined,
      );
      setTransactions(result.data);
      setTransactionsPagination((prev) => ({ ...prev, total: result.meta.total, totalPages: result.meta.totalPages }));
    } catch (error) {
      setTransactions([]);
    }
  };

  const handleAdd = () => {
    setMode('add');
    setSelectedCustomer(null);
    setTransactions([]);
    reset({
      code: '',
      name: '',
      address: '',
      phone: '',
      priceType: 1,
      defaultDiscount: 0,
      creditLimit: '',
      isBranch: false,
      excludePoints: false,
    });
  };

  const handleEdit = () => {
    if (!selectedCustomer) return;
    setMode('edit');
    reset({
      code: selectedCustomer.code,
      name: selectedCustomer.name,
      address: selectedCustomer.address,
      phone: selectedCustomer.phone,
      priceType: selectedCustomer.priceType,
      defaultDiscount: selectedCustomer.defaultDiscount,
      creditLimit: selectedCustomer.creditLimit || '',
      categoryId: selectedCustomer.categoryId,
      isBranch: selectedCustomer.isBranch ?? false,
      excludePoints: selectedCustomer.excludePoints ?? false,
    });
  };

  const handleSave = async (data: CustomerFormData) => {
    try {
      setLoading(true);
      if (mode === 'add') {
        await customersService.createCustomer(data, accessToken || undefined);
        toast.success('Pelanggan berhasil ditambahkan');
      } else if (mode === 'edit' && selectedCustomer) {
        await customersService.updateCustomer(selectedCustomer.id, data, accessToken || undefined);
        toast.success('Pelanggan berhasil diubah');
      }
      setMode('view');
      loadCustomers();
    } catch (error: any) {
      toast.error('Gagal menyimpan pelanggan: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!selectedCustomer) return;
    try {
      setLoading(true);
      await customersService.deleteCustomer(selectedCustomer.id, accessToken || undefined);
      toast.success('Pelanggan berhasil dihapus');
      setSelectedCustomer(null);
      setDeleteDialogOpen(false);
      loadCustomers();
    } catch (error: any) {
      toast.error('Gagal menghapus pelanggan: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleCancel = () => {
    setMode('view');
    setSelectedCustomer(null);
    reset();
  };

  const handleRowClick = (customer: Customer) => {
    if (mode === 'view') {
      setSelectedCustomer(customer);
      reset({
        code: customer.code,
        name: customer.name,
        address: customer.address,
        phone: customer.phone,
        priceType: customer.priceType,
        defaultDiscount: customer.defaultDiscount,
        creditLimit: customer.creditLimit || '',
        categoryId: customer.categoryId,
        isBranch: customer.isBranch ?? false,
        excludePoints: customer.excludePoints ?? false,
      });
    }
  };

  const columns: ColumnDef<Customer>[] = [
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
      cell: ({ row }) => <span className="truncate max-w-[200px]">{row.original.address}</span>,
    },
    {
      accessorKey: 'phone',
      header: 'Telepon',
    },
    {
      accessorKey: 'priceType',
      header: 'Tipe Harga',
      cell: ({ row }) => `Harga ${row.original.priceType}`,
    },
    {
      accessorKey: 'defaultDiscount',
      header: 'Diskon',
      cell: ({ row }) => `${row.original.defaultDiscount}%`,
    },
    {
      accessorKey: 'creditLimit',
      header: 'Limit Kredit',
      cell: ({ row }) => (row.original.creditLimit ? Number(row.original.creditLimit).toLocaleString('id-ID') : '-'),
    },
    {
      accessorKey: 'outstandingAr',
      header: 'Saldo Piutang',
      cell: ({ row }) => Number(row.original.outstandingAr).toLocaleString('id-ID'),
    },
    {
      accessorKey: 'points',
      header: 'Poin',
      cell: ({ row }) => Number(row.original.points || 0).toLocaleString('id-ID'),
    },
    {
      accessorKey: 'depositBalance',
      header: 'Saldo Deposit',
      cell: ({ row }) => Number(row.original.depositBalance || 0).toLocaleString('id-ID'),
    },
  ];

  const transactionColumns: ColumnDef<CustomerTransaction>[] = [
    {
      accessorKey: 'invoiceNumber',
      header: 'No. Faktur',
      cell: ({ row }) => <span className="font-mono text-xs">{row.original.invoiceNumber}</span>,
    },
    {
      accessorKey: 'saleDate',
      header: 'Tanggal',
      cell: ({ row }) => new Date(row.original.saleDate).toLocaleDateString('id-ID'),
    },
    {
      accessorKey: 'total',
      header: 'Total',
      cell: ({ row }) => Number(row.original.total).toLocaleString('id-ID'),
    },
    {
      accessorKey: 'paymentType',
      header: 'Pembayaran',
      cell: ({ row }) => row.original.paymentType.toUpperCase(),
    },
    {
      accessorKey: 'settlement',
      header: 'Status',
      cell: ({ row }) => {
        const settlement = row.original.settlement;
        return settlement === 'lunas' ? (
          <span className="text-green-600 font-medium">Lunas</span>
        ) : (
          <span className="text-orange-600 font-medium">Belum Lunas</span>
        );
      },
    },
  ];

  return (
    <div className="flex h-full flex-col gap-3 p-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Data Pelanggan</h1>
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
        canEdit={!!selectedCustomer}
        canDelete={!!selectedCustomer}
      />

      {/* Data Grid */}
      <div className="flex-1 overflow-hidden">
        <DataTable
          data={customers}
          columns={columns}
          loading={loading}
          pagination={pagination}
          onPageChange={(page) => setPagination((prev) => ({ ...prev, page }))}
          searchValue={searchValue}
          onSearch={setSearchValue}
          searchPlaceholder="Cari kode, nama, atau telepon..."
          onRowClick={handleRowClick}
          selectedRowId={selectedCustomer?.id}
          getRowId={(row) => row.id}
          compact
          className="h-[300px]"
        />
      </div>

      {/* Edit Form */}
      <Card className="p-4">
        <Tabs defaultValue="detail" className="w-full">
          <TabsList>
            <TabsTrigger value="detail">Detail Pelanggan</TabsTrigger>
            <TabsTrigger value="transactions" disabled={!selectedCustomer}>
              Riwayat Transaksi ({transactions.length})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="detail" className="space-y-4">
            <div className="grid grid-cols-3 gap-3">
              {/* Row 1 */}
              <div className="space-y-1">
                <Label htmlFor="code">Kode Pelanggan *</Label>
                <Input
                  id="code"
                  {...register('code')}
                  disabled={mode === 'view'}
                  className={errors.code ? 'border-red-500' : ''}
                />
                {errors.code && <p className="text-xs text-red-500">{errors.code.message}</p>}
              </div>

              <div className="col-span-2 space-y-1">
                <Label htmlFor="name">Nama Pelanggan *</Label>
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
                <Label htmlFor="priceType">Tipe Harga *</Label>
                <Select
                  value={priceType?.toString()}
                  onValueChange={(val) => setValue('priceType', parseInt(val))}
                  disabled={mode === 'view'}
                >
                  <SelectTrigger id="priceType">
                    <SelectValue placeholder="Pilih tipe harga" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">Harga 1</SelectItem>
                    <SelectItem value="2">Harga 2</SelectItem>
                    <SelectItem value="3">Harga 3</SelectItem>
                    <SelectItem value="4">Harga 4</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label htmlFor="defaultDiscount">Diskon Default (%)</Label>
                <Input
                  id="defaultDiscount"
                  type="number"
                  {...register('defaultDiscount', { valueAsNumber: true })}
                  disabled={mode === 'view'}
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="creditLimit">Limit Kredit</Label>
                <Input id="creditLimit" {...register('creditLimit')} disabled={mode === 'view'} />
              </div>

              {/* Row 4 */}
              <div className="space-y-1">
                <Label htmlFor="categoryId">Kategori</Label>
                <Select
                  value={categoryId?.toString()}
                  onValueChange={(val) => setValue('categoryId', parseInt(val))}
                  disabled={mode === 'view'}
                >
                  <SelectTrigger id="categoryId">
                    <SelectValue placeholder="Pilih kategori" />
                  </SelectTrigger>
                  <SelectContent>
                    {categories.map((cat) => (
                      <SelectItem key={cat.id} value={cat.id.toString()}>
                        {cat.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center space-x-2">
                <Checkbox id="isBranch" checked={isBranch} onCheckedChange={(checked) => setValue('isBranch', !!checked)} disabled={mode === 'view'} />
                <Label htmlFor="isBranch" className="cursor-pointer">
                  Cabang
                </Label>
              </div>

              <div className="flex items-center space-x-2">
                <Checkbox id="excludePoints" checked={excludePoints} onCheckedChange={(checked) => setValue('excludePoints', !!checked)} disabled={mode === 'view'} />
                <Label htmlFor="excludePoints" className="cursor-pointer">
                  Kecualikan dari Poin
                </Label>
              </div>

              {selectedCustomer && (
                <div className="space-y-1">
                  <Label className="text-muted-foreground">Saldo Piutang</Label>
                  <div className="rounded-md bg-muted px-3 py-2 text-sm font-semibold">
                    Rp {Number(selectedCustomer.outstandingAr).toLocaleString('id-ID')}
                  </div>
                </div>
              )}

              {selectedCustomer && (
                <div className="space-y-1">
                  <Label className="text-muted-foreground">Poin</Label>
                  <div className="rounded-md bg-muted px-3 py-2 text-sm font-semibold">
                    {Number(selectedCustomer.points || 0).toLocaleString('id-ID')}
                  </div>
                </div>
              )}

              {selectedCustomer && (
                <div className="space-y-1">
                  <Label className="text-muted-foreground">Saldo Deposit</Label>
                  <div className="rounded-md bg-muted px-3 py-2 text-sm font-semibold">
                    Rp {Number(selectedCustomer.depositBalance || 0).toLocaleString('id-ID')}
                  </div>
                </div>
              )}
            </div>
          </TabsContent>

          <TabsContent value="transactions" className="space-y-3">
            {transactions.length === 0 ? (
              <p className="text-sm text-muted-foreground">Belum ada transaksi</p>
            ) : (
              <DataTable
                data={transactions}
                columns={transactionColumns}
                pagination={transactionsPagination}
                onPageChange={(page) => setTransactionsPagination((prev) => ({ ...prev, page }))}
                compact
                className="h-[200px]"
              />
            )}
          </TabsContent>
        </Tabs>
      </Card>

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Hapus Pelanggan</DialogTitle>
            <DialogDescription>
              Yakin ingin menghapus pelanggan <strong>{selectedCustomer?.name}</strong>? Tindakan ini tidak dapat dibatalkan.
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
