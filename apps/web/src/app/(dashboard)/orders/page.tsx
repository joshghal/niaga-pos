'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ColumnDef } from '@tanstack/react-table';
import { Calculator, Save, PackageCheck } from 'lucide-react';
import { toast } from 'sonner';
import { DataTable } from '@/components/shared/data-table';
import { useRefreshOnFocus } from '@/components/window-manager/window-context';
import { SavingOverlay } from '@/components/shared/saving-overlay';
import { ComboboxSearch } from '@/components/shared/combobox-search';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useAuthStore } from '@/hooks/use-auth';
import { useHotkeys } from '@/hooks/use-hotkeys';
import { usePrintServer } from '@/hooks/use-print-server';
import { getServerToday } from '@/lib/server-time';
import { reorderService } from '@/services/reorder.service';
import { suppliersService } from '@/services/suppliers.service';
import { purchaseOrdersService, PurchaseOrder } from '@/services/purchase-orders.service';
import { settingsService } from '@/services/settings.service';
import { Badge } from '@/components/ui/badge';

interface ReorderSuggestion {
  productId: string;
  productCode: string;
  productName: string;
  currentStock: number;
  minStock: number;
  maxStock: number;
  unit: string;
  purchasePrice: number;
  orderQty: number;
}

interface OrderHistory {
  orderDate: string;
  productCode: string;
  productName: string;
  orderQty: number;
  unit: string;
}

type CalculationMethod = 'stockMax' | 'movement';

export default function OrdersPage() {
  const router = useRouter();
  const accessToken = useAuthStore((state) => state.accessToken);
  const [activeTab, setActiveTab] = useState('suggestions');
  const [saving, setSaving] = useState(false);

  // Suggestions tab state
  const [suggestions, setSuggestions] = useState<ReorderSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [supplierId, setSupplierId] = useState<string>('');
  const [calculationMethod, setCalculationMethod] = useState<CalculationMethod>('stockMax');
  const [startDate, setStartDate] = useState(() => {
    const today = getServerToday();
    const firstDay = today.slice(0, 8) + '01';
    return firstDay;
  });
  const [endDate, setEndDate] = useState(() => getServerToday());

  // History tab state
  const [history, setHistory] = useState<OrderHistory[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyStartDate, setHistoryStartDate] = useState(() => {
    const today = getServerToday();
    const firstDay = today.slice(0, 8) + '01';
    return firstDay;
  });
  const [historyEndDate, setHistoryEndDate] = useState(() => getServerToday());

  // Purchase Orders tab state
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [poLoading, setPoLoading] = useState(false);
  const [poPagination, setPoPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 0 });

  const { print, isConnected } = usePrintServer();

  useHotkeys({
    f4: () => handleSaveOrder(),
    f7: async () => {
      if (!accessToken || suggestions.length === 0) {
        toast.info('Tidak ada data pesanan');
        return;
      }
      try {
        const info = await settingsService.getCompanyInfo(accessToken);
        const poData = {
          companyName: info.company_name || 'POS GROSIR 6.0',
          companyAddress: info.company_address || '',
          poNumber: `PO-${Date.now()}`,
          orderDate: getServerToday(),
          supplierName: '',
          items: suggestions.map((s) => ({
            name: s.productName,
            qty: s.orderQty,
            unit: s.unit,
            price: s.purchasePrice,
            subtotal: s.orderQty * s.purchasePrice,
          })),
          subtotal: suggestions.reduce((sum, s) => sum + s.orderQty * s.purchasePrice, 0),
          tax: 0,
          total: suggestions.reduce((sum, s) => sum + s.orderQty * s.purchasePrice, 0),
          operator: '',
        };
        if (isConnected) {
          print('purchase-order', poData);
          toast.success('Mencetak nota pesanan...');
        } else {
          toast.info('Print server tidak terhubung');
        }
      } catch {
        toast.error('Gagal mencetak');
      }
    },
    escape: () => {
      if (suggestions.length > 0 || supplierId) {
        setSuggestions([]);
        setSupplierId('');
        return;
      }
      return false;
    },
  });

  const suggestionColumns: ColumnDef<ReorderSuggestion>[] = [
    {
      accessorKey: 'productCode',
      header: 'Kode',
    },
    {
      accessorKey: 'productName',
      header: 'Nama',
    },
    {
      accessorKey: 'currentStock',
      header: 'Stok Sekarang',
    },
    {
      accessorKey: 'minStock',
      header: 'Min',
    },
    {
      accessorKey: 'maxStock',
      header: 'Max',
    },
    {
      accessorKey: 'unit',
      header: 'Satuan',
    },
    {
      accessorKey: 'purchasePrice',
      header: 'Harga Beli',
      cell: ({ row }) => `Rp ${Number(row.original.purchasePrice).toLocaleString('id-ID')}`,
    },
    {
      id: 'orderQty',
      header: 'Qty Pesan',
      cell: ({ row }) => {
        const item = row.original;
        return (
          <Input
            type="number"
            value={item.orderQty || ''}
            onChange={(e) => handleOrderQuantityChange(item.productId, Number(e.target.value))}
            min="0"
            className="w-20"
          />
        );
      },
    },
  ];

  const historyColumns: ColumnDef<OrderHistory>[] = [
    {
      accessorKey: 'orderDate',
      header: 'Tanggal',
      cell: ({ row }) => new Date(row.original.orderDate).toLocaleDateString('id-ID'),
    },
    {
      accessorKey: 'productCode',
      header: 'Kode Produk',
    },
    {
      accessorKey: 'productName',
      header: 'Nama Produk',
    },
    {
      accessorKey: 'orderQty',
      header: 'Qty',
    },
    {
      accessorKey: 'unit',
      header: 'Satuan',
    },
  ];

  const statusLabels: Record<string, string> = {
    pending: 'Menunggu',
    partial: 'Sebagian',
    received: 'Diterima',
    cancelled: 'Dibatalkan',
  };

  const poColumns: ColumnDef<PurchaseOrder>[] = [
    {
      accessorKey: 'orderNumber',
      header: 'No. PO',
    },
    {
      accessorKey: 'orderDate',
      header: 'Tanggal',
      cell: ({ row }) => new Date(row.original.orderDate).toLocaleDateString('id-ID'),
    },
    {
      id: 'supplier',
      header: 'Supplier',
      cell: ({ row }) => row.original.supplier ? `${row.original.supplier.code} - ${row.original.supplier.name}` : '-',
    },
    {
      accessorKey: 'status',
      header: 'Status',
      cell: ({ row }) => (
        <Badge variant={row.original.status === 'received' ? 'default' : row.original.status === 'cancelled' ? 'destructive' : 'secondary'}>
          {statusLabels[row.original.status] || row.original.status}
        </Badge>
      ),
    },
    {
      id: 'items',
      header: 'Jumlah Item',
      cell: ({ row }) => row.original.details?.length || 0,
    },
    {
      id: 'actions',
      header: 'Aksi',
      cell: ({ row }) => {
        if (row.original.status === 'pending') {
          return (
            <Button
              size="sm"
              variant="outline"
              onClick={(e) => {
                e.stopPropagation();
                handleReceiveOrder(row.original.id);
              }}
            >
              <PackageCheck className="mr-1 h-3 w-3" />
              Terima
            </Button>
          );
        }
        return null;
      },
    },
  ];

  const loadPurchaseOrders = async () => {
    if (!accessToken) return;
    setPoLoading(true);
    try {
      const result = await purchaseOrdersService.getOrders(
        { page: poPagination.page, limit: poPagination.limit },
        accessToken || undefined,
      );
      setPurchaseOrders(result.data);
      setPoPagination((prev) => ({ ...prev, total: result.meta.total, totalPages: result.meta.totalPages }));
    } catch (error) {
      toast.error('Gagal memuat purchase orders');
      console.error(error);
    } finally {
      setPoLoading(false);
    }
  };

  const handleReceiveOrder = async (orderId: string) => {
    if (!accessToken) return;
    try {
      await purchaseOrdersService.receiveOrder(orderId, accessToken || undefined);
      toast.success('Pesanan berhasil diterima');
      loadPurchaseOrders();
    } catch (error: any) {
      toast.error('Gagal menerima pesanan: ' + (error.message || 'Unknown error'));
    }
  };

  const fetchSuppliers = async (search: string) => {
    if (!accessToken) return [];
    try {
      const result = await suppliersService.getSuppliers({ search }, accessToken || undefined);
      return result.data.map((s: any) => ({
        value: s.id,
        label: `${s.code} - ${s.name}`,
      }));
    } catch (error) {
      console.error(error);
      return [];
    }
  };

  const handleShowSuggestions = async () => {
    if (!accessToken) return;

    setLoading(true);
    try {
      const result = await reorderService.getSuggestions({ supplierId }, accessToken || undefined);
      setSuggestions(result.map((s: any) => ({ ...s, orderQty: s.orderQty || 0 })));
    } catch (error) {
      toast.error('Gagal memuat saran pemesanan');
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const handleCalculate = async () => {
    if (!accessToken) return;

    setLoading(true);
    try {
      const result = await reorderService.calculate({
        method: calculationMethod,
        supplierId,
        dateFrom: calculationMethod === 'movement' ? startDate : undefined,
        dateTo: calculationMethod === 'movement' ? endDate : undefined,
      }, accessToken || undefined);
      setSuggestions(result);
      toast.success('Kalkulasi berhasil');
    } catch (error) {
      toast.error('Gagal menghitung pemesanan');
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const handleOrderQuantityChange = (productId: string, quantity: number) => {
    setSuggestions((prev) =>
      prev.map((s) => (s.productId === productId ? { ...s, orderQty: quantity } : s))
    );
  };

  const handleSaveOrder = async () => {
    if (!accessToken) return;

    const itemsToOrder = suggestions.filter((s) => s.orderQty > 0);
    if (itemsToOrder.length === 0) {
      toast.error('Tidak ada barang yang dipesan');
      return;
    }

    setSaving(true);
    try {
      await reorderService.saveReorder({
        items: itemsToOrder.map((item) => ({
          productId: item.productId,
          orderQty: item.orderQty,
          purchasePrice: item.purchasePrice,
        })),
      }, accessToken || undefined);

      toast.success('Pesanan berhasil disimpan');
      setSuggestions([]);
      setSupplierId('');
    } catch (error) {
      toast.error('Gagal menyimpan pesanan');
      console.error(error);
    } finally {
      setSaving(false);
    }
  };

  const loadHistory = async () => {
    if (!accessToken) return;

    setHistoryLoading(true);
    try {
      const result = await reorderService.getHistory({
        dateFrom: historyStartDate,
        dateTo: historyEndDate,
      }, accessToken || undefined);
      setHistory(result);
    } catch (error) {
      toast.error('Gagal memuat riwayat pesanan');
      console.error(error);
    } finally {
      setHistoryLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'suggestions') {
      handleShowSuggestions();
    } else if (activeTab === 'history') {
      loadHistory();
    } else if (activeTab === 'purchase-orders') {
      loadPurchaseOrders();
    }
  }, [activeTab, accessToken, poPagination.page]);

  useRefreshOnFocus(() => {
    if (activeTab === 'suggestions') {
      handleShowSuggestions();
    } else if (activeTab === 'history') {
      loadHistory();
    } else if (activeTab === 'purchase-orders') {
      loadPurchaseOrders();
    }
  });

  return (
    <div className="relative p-6 space-y-4">
      {saving && <SavingOverlay message="Menyimpan pesanan..." />}
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Pemesanan / Purchase Orders</h1>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="suggestions">Saran Pemesanan</TabsTrigger>
          <TabsTrigger value="history">Riwayat</TabsTrigger>
          <TabsTrigger value="purchase-orders">Purchase Orders</TabsTrigger>
        </TabsList>

        {/* Suggestions Tab */}
        <TabsContent value="suggestions" className="space-y-4">
          {/* Filters */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 p-4 border rounded-lg bg-muted/50">
            <div>
              <Label>Supplier</Label>
              <ComboboxSearch
                placeholder="Pilih Supplier"
                fetchFn={fetchSuppliers}
                onChange={setSupplierId}
                value={supplierId}
              />
            </div>

            <div>
              <Label htmlFor="method">Metode Kalkulasi</Label>
              <Select
                value={calculationMethod}
                onValueChange={(value) => setCalculationMethod(value as CalculationMethod)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="stockMax">Stok Maksimal</SelectItem>
                  <SelectItem value="movement">Pergerakan Barang</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {calculationMethod === 'movement' && (
              <>
                <div>
                  <Label htmlFor="startDate">Dari Tanggal</Label>
                  <Input
                    id="startDate"
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="endDate">Sampai</Label>
                  <Input
                    id="endDate"
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                  />
                </div>
              </>
            )}
          </div>

          {/* Action Buttons */}
          <div className="flex gap-2">
            <Button onClick={handleShowSuggestions} disabled={loading || !supplierId}>
              Tampilkan
            </Button>
            <Button
              onClick={handleCalculate}
              disabled={loading || !supplierId || suggestions.length === 0}
              variant="outline"
            >
              <Calculator className="mr-2 h-4 w-4" />
              Estimasi
            </Button>
            <Button
              onClick={handleSaveOrder}
              disabled={loading || suggestions.filter((s) => s.orderQty > 0).length === 0}
              variant="default"
            >
              <Save className="mr-2 h-4 w-4" />
              Simpan
            </Button>
            <Button
              onClick={() => {
                const itemsToConvert = suggestions.filter((s) => s.orderQty > 0);
                if (itemsToConvert.length === 0) {
                  toast.error('Tidak ada barang yang dipesan');
                  return;
                }
                const params = new URLSearchParams();
                params.set('fromOrder', JSON.stringify(itemsToConvert.map((s) => ({
                  productId: s.productId,
                  code: s.productCode,
                  name: s.productName,
                  unit: s.unit,
                  qty: s.orderQty,
                  purchasePrice: s.purchasePrice,
                }))));
                if (supplierId) params.set('supplierId', supplierId);
                router.push(`/purchases/new?${params.toString()}`);
              }}
              disabled={suggestions.filter((s) => s.orderQty > 0).length === 0}
              variant="outline"
              data-testid="terima-barang-btn"
            >
              <PackageCheck className="mr-2 h-4 w-4" />
              Terima Barang
            </Button>
          </div>

          {/* Suggestions Grid */}
          <DataTable
            columns={suggestionColumns}
            data={suggestions}
            loading={loading}
          />
        </TabsContent>

        {/* History Tab */}
        <TabsContent value="history" className="space-y-4">
          {/* Date Filter */}
          <div className="flex items-end gap-4 p-4 border rounded-lg bg-muted/50">
            <div>
              <Label htmlFor="historyStartDate">Dari Tanggal</Label>
              <Input
                id="historyStartDate"
                type="date"
                value={historyStartDate}
                onChange={(e) => setHistoryStartDate(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="historyEndDate">Sampai</Label>
              <Input
                id="historyEndDate"
                type="date"
                value={historyEndDate}
                onChange={(e) => setHistoryEndDate(e.target.value)}
              />
            </div>
            <Button onClick={loadHistory} disabled={historyLoading}>
              Tampilkan
            </Button>
          </div>

          {/* History Grid */}
          <DataTable
            columns={historyColumns}
            data={history}
            loading={historyLoading}
          />
        </TabsContent>

        {/* Purchase Orders Tab */}
        <TabsContent value="purchase-orders" className="space-y-4">
          <DataTable
            columns={poColumns}
            data={purchaseOrders}
            loading={poLoading}
            pagination={poPagination}
            onPageChange={(page) => setPoPagination((prev) => ({ ...prev, page }))}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
