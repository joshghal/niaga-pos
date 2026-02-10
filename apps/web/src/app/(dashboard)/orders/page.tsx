'use client';

import { useState, useEffect } from 'react';
import { ColumnDef } from '@tanstack/react-table';
import { Calculator, Save } from 'lucide-react';
import { toast } from 'sonner';
import { DataTable } from '@/components/shared/data-table';
import { ComboboxSearch } from '@/components/shared/combobox-search';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useAuthStore } from '@/hooks/use-auth';
import { useHotkeys } from '@/hooks/use-hotkeys';
import { reorderService } from '@/services/reorder.service';
import { suppliersService } from '@/services/suppliers.service';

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
  const accessToken = useAuthStore((state) => state.accessToken);
  const [activeTab, setActiveTab] = useState('suggestions');

  // Suggestions tab state
  const [suggestions, setSuggestions] = useState<ReorderSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [supplierId, setSupplierId] = useState<string>('');
  const [calculationMethod, setCalculationMethod] = useState<CalculationMethod>('stockMax');
  const [startDate, setStartDate] = useState(() => {
    const today = new Date();
    const firstDay = new Date(today.getFullYear(), today.getMonth(), 1);
    return firstDay.toISOString().slice(0, 10);
  });
  const [endDate, setEndDate] = useState(() => new Date().toISOString().slice(0, 10));

  // History tab state
  const [history, setHistory] = useState<OrderHistory[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyStartDate, setHistoryStartDate] = useState(() => {
    const today = new Date();
    const firstDay = new Date(today.getFullYear(), today.getMonth(), 1);
    return firstDay.toISOString().slice(0, 10);
  });
  const [historyEndDate, setHistoryEndDate] = useState(() => new Date().toISOString().slice(0, 10));

  useHotkeys({
    f4: () => handleSaveOrder(),
    f7: () => toast.info('Cetak belum tersedia'),
    escape: () => {
      setSuggestions([]);
      setSupplierId('');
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
    if (activeTab === 'history') {
      loadHistory();
    }
  }, [activeTab, accessToken]);

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Pemesanan / Purchase Orders</h1>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="suggestions">Saran Pemesanan</TabsTrigger>
          <TabsTrigger value="history">Riwayat</TabsTrigger>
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
      </Tabs>
    </div>
  );
}
