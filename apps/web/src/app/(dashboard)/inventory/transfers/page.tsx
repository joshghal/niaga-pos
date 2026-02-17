'use client';

import { useState, useEffect } from 'react';
import { ColumnDef } from '@tanstack/react-table';
import { Plus, Trash2, Camera } from 'lucide-react';
import { CameraScanner } from '@/components/shared/camera-scanner';
import { toast } from 'sonner';
import { DataTable } from '@/components/shared/data-table';
import { useRefreshOnFocus } from '@/components/window-manager/window-context';
import { SavingOverlay } from '@/components/shared/saving-overlay';
import { ComboboxSearch } from '@/components/shared/combobox-search';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { useAuthStore } from '@/hooks/use-auth';
import { useHotkeys } from '@/hooks/use-hotkeys';
import { usePrintServer } from '@/hooks/use-print-server';
import { getServerToday } from '@/lib/server-time';
import { inventoryService } from '@/services/inventory.service';
import { productsService } from '@/services/products.service';
import { customersService } from '@/services/customers.service';

interface Transfer {
  id: string;
  transferDate: string;
  transferType: string;
  product?: { name: string };
  quantity: number;
  sellPrice: string;
  customer?: { name: string };
}

interface TransferType {
  id: string;
  name: string;
}

interface TransferItem {
  productId: string;
  productName: string;
  quantity: number;
  sellPrice: number;
}

export default function TransfersPage() {
  const accessToken = useAuthStore((state) => state.accessToken);
  const [transfers, setTransfers] = useState<Transfer[]>([]);
  const [transferTypes, setTransferTypes] = useState<TransferType[]>([]);
  const [loading, setLoading] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  // Form state
  const [formData, setFormData] = useState({
    transferDate: getServerToday(),
    transferType: '',
    customerId: '',
    notes: '',
  });

  // Items state
  const [items, setItems] = useState<TransferItem[]>([]);
  const [currentItem, setCurrentItem] = useState({
    productId: '',
    quantity: '',
    sellPrice: '',
  });
  const [cameraOpen, setCameraOpen] = useState(false);

  const { print, isConnected } = usePrintServer();

  useHotkeys({
    f2: () => handleAdd(),
    f7: () => {
      if (transfers.length === 0) {
        toast.info('Tidak ada data transfer');
        return;
      }
      const transferData = {
        companyName: 'POS GROSIR 6.0',
        transferNumber: `TF-${Date.now()}`,
        transferDate: getServerToday(),
        fromWarehouse: 'Gudang Utama',
        toWarehouse: '',
        transferType: '',
        operator: '',
        items: transfers.map((t) => ({
          name: t.product?.name || '',
          qty: t.quantity,
          unit: 'PCS',
        })),
      };
      if (isConnected) {
        print('transfer-note', transferData);
        toast.success('Mencetak nota transfer...');
      } else {
        window.print();
      }
    },
    escape: () => dialogOpen ? setDialogOpen(false) : false,
  });

  const columns: ColumnDef<Transfer>[] = [
    {
      accessorKey: 'transferDate',
      header: 'Tanggal',
      cell: ({ row }) => new Date(row.original.transferDate).toLocaleDateString('id-ID'),
    },
    {
      accessorKey: 'transferType',
      header: 'Tipe Transfer',
    },
    {
      accessorKey: 'product',
      header: 'Barang',
      cell: ({ row }) => row.original.product?.name || '-',
    },
    {
      accessorKey: 'quantity',
      header: 'Qty',
    },
    {
      accessorKey: 'sellPrice',
      header: 'Harga Jual',
      cell: ({ row }) => `Rp ${Number(row.original.sellPrice).toLocaleString('id-ID')}`,
    },
    {
      accessorKey: 'customer',
      header: 'Tujuan',
      cell: ({ row }) => row.original.customer?.name || '-',
    },
  ];

  const loadData = async () => {
    if (!accessToken) return;

    setLoading(true);
    try {
      const [transfersResult, typesResult] = await Promise.all([
        inventoryService.getTransfers(undefined, accessToken || undefined),
        inventoryService.getTransferTypes(accessToken),
      ]);
      setTransfers(transfersResult.data);
      setTransferTypes(typesResult);
    } catch (error) {
      toast.error('Gagal memuat data transfer stok');
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [accessToken]);

  useRefreshOnFocus(loadData);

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

  const fetchBranchCustomers = async (search: string) => {
    if (!accessToken) return [];
    try {
      const result = await customersService.getCustomers({ search }, accessToken || undefined);
      // Filter to show only branch customers
      return result.data
        .filter((c: any) => c.isBranch)
        .map((c: any) => ({
          value: c.id,
          label: `${c.code} - ${c.name}`,
        }));
    } catch (error) {
      console.error(error);
      return [];
    }
  };

  const handleAdd = () => {
    setFormData({
      transferDate: getServerToday(),
      transferType: '',
      customerId: '',
      notes: '',
    });
    setItems([]);
    setCurrentItem({ productId: '', quantity: '', sellPrice: '' });
    setDialogOpen(true);
  };

  const handleAddItem = async () => {
    if (!currentItem.productId || !currentItem.quantity || !currentItem.sellPrice) {
      toast.error('Lengkapi data barang');
      return;
    }

    // Fetch product name
    try {
      const product = await productsService.lookupProduct(accessToken!, currentItem.productId);
      setItems([
        ...items,
        {
          productId: currentItem.productId,
          productName: product.name,
          quantity: Number(currentItem.quantity),
          sellPrice: Number(currentItem.sellPrice),
        },
      ]);
      setCurrentItem({ productId: '', quantity: '', sellPrice: '' });
    } catch (error) {
      toast.error('Gagal menambahkan barang');
    }
  };

  const handleRemoveItem = (index: number) => {
    setItems(items.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken || items.length === 0) {
      toast.error('Tambahkan minimal 1 barang');
      return;
    }

    setSaving(true);
    try {
      await inventoryService.createTransfer({
        transferType: formData.transferType,
        customerId: formData.customerId,
        notes: formData.notes,
        items: items.map((item) => ({
          productId: item.productId,
          quantity: item.quantity,
          sellPrice: item.sellPrice,
        })),
      }, accessToken || undefined);

      toast.success('Transfer stok berhasil disimpan');
      setDialogOpen(false);
      loadData();
    } catch (error) {
      toast.error('Gagal menyimpan transfer stok');
      console.error(error);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="relative p-6 space-y-4">
      {saving && <SavingOverlay message="Menyimpan transfer..." />}
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Transfer Stok / Stock Transfers</h1>
      </div>

      {/* Add Button */}
      <Button onClick={handleAdd}>
        <Plus className="mr-2 h-4 w-4" />
        Tambah Transfer (F2)
      </Button>

      {/* Transfers Grid */}
      <DataTable
        columns={columns}
        data={transfers}
        loading={loading}
      />

      <CameraScanner
        open={cameraOpen}
        onScan={async (code) => {
          setCameraOpen(false);
          try {
            const product = await productsService.lookupProduct(code, accessToken || '');
            setCurrentItem({ ...currentItem, productId: product.id, sellPrice: String(Number(product.sellPrice1)) });
            toast.success(`${product.name}`);
          } catch { toast.error(`Barang tidak ditemukan: ${code}`); }
        }}
        onClose={() => setCameraOpen(false)}
      />

      {/* Add Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Tambah Transfer Stok</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="transferDate">Tanggal Transfer</Label>
                <Input
                  id="transferDate"
                  type="date"
                  value={formData.transferDate}
                  onChange={(e) => setFormData({ ...formData, transferDate: e.target.value })}
                  required
                />
              </div>

              <div>
                <Label htmlFor="transferType">Tipe Transfer</Label>
                <Select
                  value={formData.transferType}
                  onValueChange={(value) => setFormData({ ...formData, transferType: value })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Pilih Tipe" />
                  </SelectTrigger>
                  <SelectContent>
                    {transferTypes.map((type) => (
                      <SelectItem key={type.id} value={type.name}>
                        {type.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div>
              <Label htmlFor="customer">Tujuan (Cabang)</Label>
              <ComboboxSearch
                placeholder="Pilih Cabang"
                fetchFn={fetchBranchCustomers}
                onChange={(value) => setFormData({ ...formData, customerId: value })}
                value={formData.customerId}
              />
            </div>

            <div>
              <Label htmlFor="notes">Catatan</Label>
              <Input
                id="notes"
                value={formData.notes}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              />
            </div>

            {/* Items Section */}
            <div className="border rounded-lg p-4 space-y-4">
              <h3 className="font-semibold">Barang</h3>

              {/* Current Item Input */}
              <div className="grid grid-cols-4 gap-2">
                <div className="col-span-2">
                  <Label>Produk</Label>
                  <div className="flex gap-1">
                    <div className="flex-1">
                      <ComboboxSearch
                        placeholder="Pilih Produk"
                        fetchFn={fetchProducts}
                        onChange={(value) => setCurrentItem({ ...currentItem, productId: value })}
                        value={currentItem.productId}
                      />
                    </div>
                    <Button variant="outline" size="icon" className="h-9 w-9 shrink-0" onClick={() => setCameraOpen(true)} title="Scan barcode">
                      <Camera className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
                <div>
                  <Label htmlFor="qty">Qty</Label>
                  <Input
                    id="qty"
                    type="number"
                    value={currentItem.quantity}
                    onChange={(e) => setCurrentItem({ ...currentItem, quantity: e.target.value })}
                    min="1"
                  />
                </div>
                <div>
                  <Label htmlFor="sellPrice">Harga Jual</Label>
                  <Input
                    id="sellPrice"
                    type="number"
                    value={currentItem.sellPrice}
                    onChange={(e) => setCurrentItem({ ...currentItem, sellPrice: e.target.value })}
                    min="0"
                  />
                </div>
              </div>
              <Button type="button" onClick={handleAddItem} size="sm">
                <Plus className="mr-2 h-4 w-4" />
                Tambah Barang
              </Button>

              {/* Items List */}
              {items.length > 0 && (
                <div className="border rounded">
                  <table className="w-full">
                    <thead className="bg-muted">
                      <tr>
                        <th className="p-2 text-left">Barang</th>
                        <th className="p-2 text-right">Qty</th>
                        <th className="p-2 text-right">Harga Jual</th>
                        <th className="p-2"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.map((item, index) => (
                        <tr key={index} className="border-t">
                          <td className="p-2">{item.productName}</td>
                          <td className="p-2 text-right">{item.quantity}</td>
                          <td className="p-2 text-right">Rp {item.sellPrice.toLocaleString('id-ID')}</td>
                          <td className="p-2 text-right">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => handleRemoveItem(index)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <Button
              type="submit"
              className="w-full"
              disabled={!formData.transferType || !formData.customerId || items.length === 0}
            >
              Simpan Transfer
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
