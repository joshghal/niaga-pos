'use client';

import { useState, useEffect } from 'react';
import { ColumnDef } from '@tanstack/react-table';
import { Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { DataTable } from '@/components/shared/data-table';
import { useRefreshOnFocus } from '@/components/window-manager/window-context';
import { SavingOverlay } from '@/components/shared/saving-overlay';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { useAuthStore } from '@/hooks/use-auth';
import { useHotkeys } from '@/hooks/use-hotkeys';
import { getServerToday } from '@/lib/server-time';
import { financeService } from '@/services/finance.service';

interface CashTransaction {
  id: string;
  transactionCode: string;
  transactionDate: string;
  description: string;
  amount: string;
  direction: 'masuk' | 'keluar';
}

interface CashSummary {
  totalIn: number;
  totalOut: number;
  balance: number;
}

export default function CashPage() {
  const accessToken = useAuthStore((state) => state.accessToken);
  const [transactions, setTransactions] = useState<CashTransaction[]>([]);
  const [summary, setSummary] = useState<CashSummary>({ totalIn: 0, totalOut: 0, balance: 0 });
  const [loading, setLoading] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  // Filter state
  const [startDate, setStartDate] = useState(() => {
    const today = getServerToday();
    const firstDay = today.slice(0, 8) + '01';
    return firstDay;
  });
  const [endDate, setEndDate] = useState(() => getServerToday());

  // Form state
  const [formData, setFormData] = useState({
    transactionDate: getServerToday(),
    direction: 'masuk' as 'masuk' | 'keluar',
    amount: '',
    description: '',
  });

  useHotkeys({
    f2: () => setDialogOpen(true),
    f7: () => toast.info('Cetak belum tersedia'),
    escape: () => dialogOpen ? setDialogOpen(false) : false,
  });

  const columns: ColumnDef<CashTransaction>[] = [
    {
      accessorKey: 'transactionCode',
      header: 'Kode Transaksi',
    },
    {
      accessorKey: 'transactionDate',
      header: 'Tanggal',
      cell: ({ row }) => new Date(row.original.transactionDate).toLocaleDateString('id-ID'),
    },
    {
      accessorKey: 'description',
      header: 'Keterangan',
    },
    {
      accessorKey: 'amount',
      header: 'Uang Masuk',
      cell: ({ row }) => row.original.direction === 'masuk'
        ? `Rp ${Number(row.original.amount).toLocaleString('id-ID')}`
        : '-',
    },
    {
      accessorKey: 'amount',
      header: 'Uang Keluar',
      cell: ({ row }) => row.original.direction === 'keluar'
        ? `Rp ${Number(row.original.amount).toLocaleString('id-ID')}`
        : '-',
    },
  ];

  const loadData = async () => {
    if (!accessToken) return;

    setLoading(true);
    try {
      const result = await financeService.getCash({ from: startDate, to: endDate }, accessToken || undefined);
      setTransactions(result.data);
      setSummary(result.summary);
    } catch (error) {
      toast.error('Gagal memuat data kas');
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [accessToken]);

  useRefreshOnFocus(loadData);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken) return;

    setSaving(true);
    try {
      await financeService.createCash({
        direction: formData.direction,
        amount: Number(formData.amount),
        description: formData.description,
      }, accessToken || undefined);

      toast.success('Transaksi kas berhasil disimpan');
      setDialogOpen(false);
      setFormData({
        transactionDate: getServerToday(),
        direction: 'masuk',
        amount: '',
        description: '',
      });
      loadData();
    } catch (error) {
      toast.error('Gagal menyimpan transaksi kas');
      console.error(error);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!accessToken) return;
    if (!confirm('Hapus transaksi kas ini?')) return;

    try {
      await financeService.deleteCash(id, accessToken || undefined);
      toast.success('Transaksi kas berhasil dihapus');
      loadData();
    } catch (error) {
      toast.error('Gagal menghapus transaksi kas');
      console.error(error);
    }
  };

  return (
    <div className="relative p-6 space-y-4">
      {saving && <SavingOverlay message="Menyimpan kas..." />}
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Kas / Cash Book</h1>
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="mr-2 h-4 w-4" />
              Tambah Transaksi
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Tambah Transaksi Kas</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <Label htmlFor="transactionDate">Tanggal</Label>
                <Input
                  id="transactionDate"
                  type="date"
                  value={formData.transactionDate}
                  onChange={(e) => setFormData({ ...formData, transactionDate: e.target.value })}
                  required
                />
              </div>

              <div>
                <Label>Jenis</Label>
                <RadioGroup
                  value={formData.direction}
                  onValueChange={(value) => setFormData({ ...formData, direction: value as 'masuk' | 'keluar' })}
                >
                  <div className="flex items-center space-x-2">
                    <RadioGroupItem value="masuk" id="masuk" />
                    <Label htmlFor="masuk">Uang Masuk</Label>
                  </div>
                  <div className="flex items-center space-x-2">
                    <RadioGroupItem value="keluar" id="keluar" />
                    <Label htmlFor="keluar">Uang Keluar</Label>
                  </div>
                </RadioGroup>
              </div>

              <div>
                <Label htmlFor="amount">Jumlah</Label>
                <Input
                  id="amount"
                  type="number"
                  value={formData.amount}
                  onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                  required
                  min="0"
                />
              </div>

              <div>
                <Label htmlFor="description">Keterangan</Label>
                <Input
                  id="description"
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  required
                />
              </div>

              <Button type="submit" className="w-full">Simpan</Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {/* Date Filter */}
      <div className="flex items-end gap-4 p-4 border rounded-lg bg-muted/50">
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
        <Button onClick={loadData} disabled={loading}>
          Tampilkan
        </Button>
      </div>

      {/* Transactions Grid */}
      <DataTable
        columns={columns}
        data={transactions}
        loading={loading}
      />

      {/* Summary */}
      <div className="border rounded-lg p-6 bg-muted/30 space-y-3">
        <div className="flex justify-between items-center">
          <span className="text-lg font-semibold">Jumlah Uang Masuk:</span>
          <span className="text-2xl font-bold text-green-600">
            Rp {Number(summary.totalIn).toLocaleString('id-ID')}
          </span>
        </div>
        <div className="flex justify-between items-center">
          <span className="text-lg font-semibold">Jumlah Uang Keluar:</span>
          <span className="text-2xl font-bold text-red-600">
            Rp {Number(summary.totalOut).toLocaleString('id-ID')}
          </span>
        </div>
        <div className="flex justify-between items-center pt-3 border-t">
          <span className="text-xl font-bold">Saldo:</span>
          <span className="text-3xl font-bold text-blue-600">
            Rp {Number(summary.balance).toLocaleString('id-ID')}
          </span>
        </div>
      </div>
    </div>
  );
}
