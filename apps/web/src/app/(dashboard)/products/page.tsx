'use client';

import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { ColumnDef } from '@tanstack/react-table';
import { Trash2, Plus, Lock } from 'lucide-react';
import { useAuthStore } from '@/hooks/use-auth';
import { productsService, Product, ProductAlias, ProductPrice } from '@/services/products.service';
import { categoriesService, Category } from '@/services/categories.service';
import { suppliersService, Supplier } from '@/services/suppliers.service';
import { CRUDToolbar, FormMode } from '@/components/shared/crud-toolbar';
import { DataTable } from '@/components/shared/data-table';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

const productSchema = z.object({
  code: z.string().min(1, 'Kode barang wajib diisi'),
  barcode: z.string().min(1, 'Barcode wajib diisi'),
  name: z.string().min(1, 'Nama barang wajib diisi'),
  unit: z.string().min(1, 'Satuan wajib diisi'),
  costPrice: z.string().min(1, 'Harga beli wajib diisi'),
  sellPrice1: z.string().min(1, 'Harga jual 1 wajib diisi'),
  sellPrice2: z.string().optional(),
  sellPrice3: z.string().optional(),
  sellPrice4: z.string().optional(),
  minStock: z.string().optional(),
  maxStock: z.string().optional(),
  defaultDiscount: z.string().optional(),
  taxRate: z.number().optional(),
  categoryId: z.number().optional(),
  defaultSupplierId: z.string().optional(),
  isService: z.boolean().optional(),
  isActive: z.boolean().optional(),
  isPriceLocked: z.boolean().optional(),
  commissionPct: z.string().optional(),
  imageUrl: z.string().optional(),
  packaging1Name: z.string().optional(),
  packaging1Qty: z.string().optional(),
  packaging2Name: z.string().optional(),
  packaging2Qty: z.string().optional(),
});

type ProductFormData = z.infer<typeof productSchema>;

export default function ProductsPage() {
  const { accessToken } = useAuthStore();
  const [mode, setMode] = useState<FormMode>('view');
  const [loading, setLoading] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 0 });
  const [searchValue, setSearchValue] = useState('');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [aliases, setAliases] = useState<ProductAlias[]>([]);
  const [newAlias, setNewAlias] = useState('');
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [filterCategoryId, setFilterCategoryId] = useState<number | undefined>(undefined);
  const [fifoBatches, setFifoBatches] = useState<any[]>([]);
  const [prices, setPrices] = useState<ProductPrice[]>([]);

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm<ProductFormData>({
    resolver: zodResolver(productSchema),
    defaultValues: {
      isActive: true,
      isService: false,
      taxRate: 0,
    },
  });

  const categoryId = watch('categoryId');
  const defaultSupplierId = watch('defaultSupplierId');
  const isActive = watch('isActive');
  const isService = watch('isService');
  const isPriceLocked = watch('isPriceLocked');

  useEffect(() => {
    loadProducts();
    loadCategories();
    loadSuppliers();
  }, [pagination.page, searchValue, filterCategoryId]);

  const loadProducts = async () => {
    try {
      setLoading(true);
      const result = await productsService.getProducts(
        { page: pagination.page, limit: pagination.limit, search: searchValue, categoryId: filterCategoryId },
        accessToken || undefined,
      );
      setProducts(result.data);
      setPagination((prev) => ({ ...prev, total: result.meta.total, totalPages: result.meta.totalPages }));
    } catch (error: any) {
      toast.error('Gagal memuat data produk: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const loadCategories = async () => {
    try {
      const result = await categoriesService.getCategories({ page: 1, limit: 100 }, accessToken || undefined);
      setCategories(result.data);
    } catch (error) {
      // Silent fail for dropdown data
    }
  };

  const loadSuppliers = async () => {
    try {
      const result = await suppliersService.getSuppliers({ page: 1, limit: 100 }, accessToken || undefined);
      setSuppliers(result.data);
    } catch (error) {
      // Silent fail for dropdown data
    }
  };

  const loadAliases = async (productId: string) => {
    try {
      const product = await productsService.getProduct(productId, accessToken || undefined);
      // Backend includes aliases in product response
      setAliases((product as any).aliases || []);
      setPrices((product as any).prices || []);
    } catch (error) {
      setAliases([]);
      setPrices([]);
    }
  };

  const loadFifoBatches = async (productId: string) => {
    try {
      const batches = await productsService.getFifoBatches(productId, accessToken || undefined);
      setFifoBatches(batches);
    } catch (error) {
      setFifoBatches([]);
    }
  };

  const handleAdd = () => {
    setMode('add');
    setSelectedProduct(null);
    setAliases([]);
    setFifoBatches([]);
    setPrices([]);
    reset({
      code: '',
      barcode: '',
      name: '',
      unit: '',
      costPrice: '',
      sellPrice1: '',
      sellPrice2: '',
      sellPrice3: '',
      sellPrice4: '',
      minStock: '',
      maxStock: '',
      defaultDiscount: '',
      taxRate: 0,
      isActive: true,
      isService: false,
      isPriceLocked: false,
    });
  };

  const handleEdit = () => {
    if (!selectedProduct) return;
    setMode('edit');
    reset({
      code: selectedProduct.code,
      barcode: selectedProduct.barcode,
      name: selectedProduct.name,
      unit: selectedProduct.unit,
      costPrice: selectedProduct.costPrice,
      sellPrice1: selectedProduct.sellPrice1,
      sellPrice2: selectedProduct.sellPrice2 || '',
      sellPrice3: selectedProduct.sellPrice3 || '',
      sellPrice4: selectedProduct.sellPrice4 || '',
      minStock: selectedProduct.minStock || '',
      maxStock: selectedProduct.maxStock || '',
      defaultDiscount: selectedProduct.defaultDiscount || '',
      taxRate: selectedProduct.taxRate || 0,
      categoryId: selectedProduct.categoryId,
      defaultSupplierId: selectedProduct.defaultSupplierId,
      isActive: selectedProduct.isActive ?? true,
      isService: selectedProduct.isService ?? false,
      isPriceLocked: selectedProduct.isPriceLocked ?? false,
    });
    loadAliases(selectedProduct.id);
    loadFifoBatches(selectedProduct.id);
  };

  const handleSave = async (data: ProductFormData) => {
    try {
      setLoading(true);
      if (mode === 'add') {
        await productsService.createProduct(data, accessToken || undefined);
        toast.success('Produk berhasil ditambahkan');
      } else if (mode === 'edit' && selectedProduct) {
        await productsService.updateProduct(selectedProduct.id, data, accessToken || undefined);
        toast.success('Produk berhasil diubah');
      }
      setMode('view');
      loadProducts();
    } catch (error: any) {
      toast.error('Gagal menyimpan produk: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!selectedProduct) return;
    try {
      setLoading(true);
      await productsService.deleteProduct(selectedProduct.id, accessToken || undefined);
      toast.success('Produk berhasil dihapus');
      setSelectedProduct(null);
      setDeleteDialogOpen(false);
      loadProducts();
    } catch (error: any) {
      toast.error('Gagal menghapus produk: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleCancel = () => {
    setMode('view');
    setSelectedProduct(null);
    reset();
  };

  const handleRowClick = (product: Product) => {
    if (mode === 'view') {
      setSelectedProduct(product);
      reset({
        code: product.code,
        barcode: product.barcode,
        name: product.name,
        unit: product.unit,
        costPrice: product.costPrice,
        sellPrice1: product.sellPrice1,
        sellPrice2: product.sellPrice2 || '',
        sellPrice3: product.sellPrice3 || '',
        sellPrice4: product.sellPrice4 || '',
        minStock: product.minStock || '',
        maxStock: product.maxStock || '',
        defaultDiscount: product.defaultDiscount || '',
        taxRate: product.taxRate || 0,
        categoryId: product.categoryId,
        defaultSupplierId: product.defaultSupplierId,
        isActive: product.isActive ?? true,
        isService: product.isService ?? false,
        isPriceLocked: product.isPriceLocked ?? false,
      });
      loadAliases(product.id);
      loadFifoBatches(product.id);
    }
  };

  const handleAddAlias = async () => {
    if (!selectedProduct || !newAlias.trim()) return;
    try {
      const alias = await productsService.addAlias(selectedProduct.id, newAlias.trim(), accessToken || undefined);
      setAliases([...aliases, alias]);
      setNewAlias('');
      toast.success('Alias berhasil ditambahkan');
    } catch (error: any) {
      toast.error('Gagal menambahkan alias: ' + error.message);
    }
  };

  const handleDeleteAlias = async (aliasId: string) => {
    if (!selectedProduct) return;
    try {
      await productsService.deleteAlias(selectedProduct.id, aliasId, accessToken || undefined);
      setAliases(aliases.filter((a) => a.id !== aliasId));
      toast.success('Alias berhasil dihapus');
    } catch (error: any) {
      toast.error('Gagal menghapus alias: ' + error.message);
    }
  };

  const columns: ColumnDef<Product>[] = [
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
      accessorKey: 'category.name',
      header: 'Kategori',
      cell: ({ row }) => row.original.category?.name || '-',
    },
    {
      accessorKey: 'unit',
      header: 'Satuan',
    },
    {
      accessorKey: 'costPrice',
      header: 'Harga Beli',
      cell: ({ row }) => Number(row.original.costPrice).toLocaleString('id-ID'),
    },
    {
      accessorKey: 'sellPrice1',
      header: 'Harga Jual 1',
      cell: ({ row }) => (
        <div className="flex items-center gap-1">
          <span>{Number(row.original.sellPrice1).toLocaleString('id-ID')}</span>
          {row.original.isPriceLocked && <Lock className="h-3 w-3 text-muted-foreground" />}
        </div>
      ),
    },
    {
      id: 'margin',
      header: 'Margin',
      cell: ({ row }) => {
        const cost = Number(row.original.costPrice);
        const sell = Number(row.original.sellPrice1);
        if (cost <= 0) return '-';
        return ((sell - cost) / cost * 100).toFixed(1) + '%';
      },
    },
    {
      accessorKey: 'stockActual',
      header: 'Stok',
      cell: ({ row }) => row.original.stockActual.toLocaleString('id-ID'),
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
        <h1 className="text-2xl font-bold">Data Barang</h1>
      </div>

      {/* Toolbar (VB6: Command buttons) */}
      <CRUDToolbar
        mode={mode}
        onAdd={handleAdd}
        onEdit={handleEdit}
        onSave={handleSubmit(handleSave)}
        onDelete={() => setDeleteDialogOpen(true)}
        onCancel={handleCancel}
        loading={loading}
        canEdit={!!selectedProduct}
        canDelete={!!selectedProduct}
      />

      {/* Category Filter */}
      <div className="flex items-center gap-2">
        <Label>Filter Kategori:</Label>
        <Select
          value={filterCategoryId?.toString() ?? 'all'}
          onValueChange={(val) => {
            setFilterCategoryId(val === 'all' ? undefined : parseInt(val));
            setPagination((prev) => ({ ...prev, page: 1 }));
          }}
        >
          <SelectTrigger className="w-[200px]" data-testid="category-filter">
            <SelectValue placeholder="Semua Kategori" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Semua Kategori</SelectItem>
            {categories.map((cat) => (
              <SelectItem key={cat.id} value={cat.id.toString()}>
                {cat.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Data Grid */}
      <div className="flex-1 overflow-hidden">
        <DataTable
          data={products}
          columns={columns}
          loading={loading}
          pagination={pagination}
          onPageChange={(page) => setPagination((prev) => ({ ...prev, page }))}
          searchValue={searchValue}
          onSearch={setSearchValue}
          searchPlaceholder="Cari kode, nama, atau barcode..."
          onRowClick={handleRowClick}
          selectedRowId={selectedProduct?.id}
          getRowId={(row) => row.id}
          compact
          className="h-[300px]"
        />
      </div>

      {/* Edit Form (VB6: Frame at bottom) */}
      <Card className="p-4">
        <Tabs defaultValue="detail" className="w-full">
          <TabsList>
            <TabsTrigger value="detail">Detail Barang</TabsTrigger>
            <TabsTrigger value="packaging">Kemasan</TabsTrigger>
            <TabsTrigger value="aliases" disabled={!selectedProduct}>
              Alias ({aliases.length})
            </TabsTrigger>
            <TabsTrigger value="breakpoints" disabled={!selectedProduct}>
              Harga Breakpoint
            </TabsTrigger>
            <TabsTrigger value="fifo" disabled={!selectedProduct}>
              Batch FIFO
            </TabsTrigger>
          </TabsList>

          <TabsContent value="detail" className="space-y-4">
            <div className="grid grid-cols-4 gap-3">
              {/* Row 1 */}
              <div className="space-y-1">
                <Label htmlFor="code">Kode Barang *</Label>
                <Input
                  id="code"
                  {...register('code')}
                  disabled={mode === 'view'}
                  className={errors.code ? 'border-red-500' : ''}
                />
                {errors.code && <p className="text-xs text-red-500">{errors.code.message}</p>}
              </div>

              <div className="space-y-1">
                <Label htmlFor="barcode">Barcode *</Label>
                <Input
                  id="barcode"
                  {...register('barcode')}
                  disabled={mode === 'view'}
                  className={errors.barcode ? 'border-red-500' : ''}
                />
                {errors.barcode && <p className="text-xs text-red-500">{errors.barcode.message}</p>}
              </div>

              <div className="col-span-2 space-y-1">
                <Label htmlFor="name">Nama Barang *</Label>
                <Input
                  id="name"
                  {...register('name')}
                  disabled={mode === 'view'}
                  className={errors.name ? 'border-red-500' : ''}
                />
                {errors.name && <p className="text-xs text-red-500">{errors.name.message}</p>}
              </div>

              {/* Row 2 */}
              <div className="space-y-1">
                <Label htmlFor="unit">Satuan *</Label>
                <Input id="unit" {...register('unit')} disabled={mode === 'view'} className={errors.unit ? 'border-red-500' : ''} />
                {errors.unit && <p className="text-xs text-red-500">{errors.unit.message}</p>}
              </div>

              <div className="space-y-1">
                <Label htmlFor="costPrice">Harga Beli *</Label>
                <Input
                  id="costPrice"
                  {...register('costPrice')}
                  disabled={mode === 'view'}
                  className={errors.costPrice ? 'border-red-500' : ''}
                />
                {errors.costPrice && <p className="text-xs text-red-500">{errors.costPrice.message}</p>}
              </div>

              <div className="space-y-1">
                <Label htmlFor="sellPrice1">Harga Jual 1 *</Label>
                <Input
                  id="sellPrice1"
                  {...register('sellPrice1')}
                  disabled={mode === 'view'}
                  className={errors.sellPrice1 ? 'border-red-500' : ''}
                />
                {errors.sellPrice1 && <p className="text-xs text-red-500">{errors.sellPrice1.message}</p>}
              </div>

              <div className="space-y-1">
                <Label htmlFor="sellPrice2">Harga Jual 2</Label>
                <Input id="sellPrice2" {...register('sellPrice2')} disabled={mode === 'view'} />
              </div>

              {/* Row 3 */}
              <div className="space-y-1">
                <Label htmlFor="sellPrice3">Harga Jual 3</Label>
                <Input id="sellPrice3" {...register('sellPrice3')} disabled={mode === 'view'} />
              </div>

              <div className="space-y-1">
                <Label htmlFor="sellPrice4">Harga Jual 4</Label>
                <Input id="sellPrice4" {...register('sellPrice4')} disabled={mode === 'view'} />
              </div>

              <div className="space-y-1">
                <Label htmlFor="minStock">Stok Minimum</Label>
                <Input id="minStock" {...register('minStock')} disabled={mode === 'view'} />
              </div>

              <div className="space-y-1">
                <Label htmlFor="maxStock">Stok Maksimum</Label>
                <Input id="maxStock" {...register('maxStock')} disabled={mode === 'view'} />
              </div>

              {/* Row 4 */}
              <div className="space-y-1">
                <Label htmlFor="defaultDiscount">Diskon Default (%)</Label>
                <Input id="defaultDiscount" {...register('defaultDiscount')} disabled={mode === 'view'} />
              </div>

              <div className="space-y-1">
                <Label htmlFor="taxRate">Pajak (%)</Label>
                <Input
                  id="taxRate"
                  type="number"
                  {...register('taxRate', { valueAsNumber: true })}
                  disabled={mode === 'view'}
                />
              </div>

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

              <div className="space-y-1">
                <Label htmlFor="defaultSupplierId">Supplier Default</Label>
                <Select
                  value={defaultSupplierId}
                  onValueChange={(val) => setValue('defaultSupplierId', val)}
                  disabled={mode === 'view'}
                >
                  <SelectTrigger id="defaultSupplierId">
                    <SelectValue placeholder="Pilih supplier" />
                  </SelectTrigger>
                  <SelectContent>
                    {suppliers.map((sup) => (
                      <SelectItem key={sup.id} value={sup.id}>
                        {sup.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Row 5 */}
              <div className="space-y-1">
                <Label htmlFor="commissionPct">Komisi (%)</Label>
                <Input id="commissionPct" {...register('commissionPct')} disabled={mode === 'view'} />
              </div>

              <div className="col-span-3 space-y-1">
                <Label htmlFor="imageUrl">URL Gambar</Label>
                <Input id="imageUrl" {...register('imageUrl')} disabled={mode === 'view'} placeholder="https://..." />
              </div>

              {/* Row 6 */}
              <div className="flex items-center space-x-2">
                <Checkbox id="isService" checked={isService} onCheckedChange={(checked) => setValue('isService', !!checked)} disabled={mode === 'view'} />
                <Label htmlFor="isService" className="cursor-pointer">
                  Barang Jasa
                </Label>
              </div>

              <div className="flex items-center space-x-2">
                <Checkbox id="isActive" checked={isActive} onCheckedChange={(checked) => setValue('isActive', !!checked)} disabled={mode === 'view'} />
                <Label htmlFor="isActive" className="cursor-pointer">
                  Aktif
                </Label>
              </div>

              <div className="flex items-center space-x-2">
                <Checkbox id="isPriceLocked" checked={isPriceLocked} onCheckedChange={(checked) => setValue('isPriceLocked', !!checked)} disabled={mode === 'view'} />
                <Label htmlFor="isPriceLocked" className="cursor-pointer">
                  Kunci Harga
                </Label>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="packaging" className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              {/* Packaging Level 1 */}
              <div className="space-y-2">
                <h3 className="font-semibold text-sm">Kemasan Level 1</h3>
                <div className="space-y-1">
                  <Label htmlFor="packaging1Name">Satuan 1</Label>
                  <Input
                    id="packaging1Name"
                    {...register('packaging1Name')}
                    disabled={mode === 'view'}
                    placeholder="Contoh: Box"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="packaging1Qty">Isi 1 (Konversi)</Label>
                  <Input
                    id="packaging1Qty"
                    {...register('packaging1Qty')}
                    disabled={mode === 'view'}
                    placeholder="Contoh: 12"
                  />
                </div>
              </div>

              {/* Packaging Level 2 */}
              <div className="space-y-2">
                <h3 className="font-semibold text-sm">Kemasan Level 2</h3>
                <div className="space-y-1">
                  <Label htmlFor="packaging2Name">Satuan 2</Label>
                  <Input
                    id="packaging2Name"
                    {...register('packaging2Name')}
                    disabled={mode === 'view'}
                    placeholder="Contoh: Karton"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="packaging2Qty">Isi 2 (Konversi)</Label>
                  <Input
                    id="packaging2Qty"
                    {...register('packaging2Qty')}
                    disabled={mode === 'view'}
                    placeholder="Contoh: 144"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="font-semibold text-sm">Harga Breakpoint (Informasi)</h3>
              <p className="text-xs text-muted-foreground">
                Harga breakpoint dikelola di backend melalui minQuantity per produk
              </p>
            </div>
          </TabsContent>

          <TabsContent value="aliases" className="space-y-3">
            {mode !== 'view' && (
              <div className="flex gap-2">
                <Input
                  placeholder="Tambah alias baru..."
                  value={newAlias}
                  onChange={(e) => setNewAlias(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddAlias();
                    }
                  }}
                />
                <Button onClick={handleAddAlias} size="sm">
                  <Plus className="h-4 w-4 mr-1" />
                  Tambah
                </Button>
              </div>
            )}

            <div className="space-y-1">
              {aliases.length === 0 ? (
                <p className="text-sm text-muted-foreground">Belum ada alias</p>
              ) : (
                aliases.map((alias) => (
                  <div key={alias.id} className="flex items-center justify-between rounded-md border px-3 py-2">
                    <span className="text-sm">{alias.alias}</span>
                    {mode !== 'view' && (
                      <Button variant="ghost" size="sm" onClick={() => handleDeleteAlias(alias.id)} className="h-6 w-6 p-0">
                        <Trash2 className="h-3 w-3 text-destructive" />
                      </Button>
                    )}
                  </div>
                ))
              )}
            </div>
          </TabsContent>

          <TabsContent value="breakpoints" className="space-y-3">
            {prices.length === 0 ? (
              <p className="text-sm text-muted-foreground">Belum ada harga breakpoint</p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b">
                    <th className="py-2 text-left">Level</th>
                    <th className="py-2 text-left">Qty Minimum</th>
                    <th className="py-2 text-left">Harga Jual</th>
                  </tr>
                </thead>
                <tbody>
                  {prices.map((p, idx) => (
                    <tr key={idx} className="border-b">
                      <td className="py-2">{p.priceType}</td>
                      <td className="py-2">{p.minQuantity}</td>
                      <td className="py-2">{Number(p.sellPrice).toLocaleString('id-ID')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </TabsContent>

          <TabsContent value="fifo" className="space-y-3">
            {fifoBatches.length === 0 ? (
              <p className="text-sm text-muted-foreground">Belum ada batch FIFO aktif</p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b">
                    <th className="py-2 text-left">Tgl Pembelian</th>
                    <th className="py-2 text-left">No Faktur</th>
                    <th className="py-2 text-left">Sisa</th>
                    <th className="py-2 text-left">Harga Beli</th>
                  </tr>
                </thead>
                <tbody>
                  {fifoBatches.map((b: any, idx: number) => (
                    <tr key={idx} className="border-b">
                      <td className="py-2">{b.purchaseDate ? new Date(b.purchaseDate).toLocaleDateString('id-ID') : '-'}</td>
                      <td className="py-2 font-mono text-xs">{b.invoice || b.purchaseHeader?.invoiceNumber || '-'}</td>
                      <td className="py-2">{b.remaining}</td>
                      <td className="py-2">{Number(b.costPrice).toLocaleString('id-ID')}</td>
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
            <DialogTitle>Hapus Produk</DialogTitle>
            <DialogDescription>
              Yakin ingin menghapus produk <strong>{selectedProduct?.name}</strong>? Tindakan ini tidak dapat dibatalkan.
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
