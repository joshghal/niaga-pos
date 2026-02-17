'use client';

import { useState, useEffect } from 'react';
import { ColumnDef } from '@tanstack/react-table';
import { Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { DataTable } from '@/components/shared/data-table';
import { useRefreshOnFocus } from '@/components/window-manager/window-context';
import { SavingOverlay } from '@/components/shared/saving-overlay';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuthStore } from '@/hooks/use-auth';
import { getServerToday } from '@/lib/server-time';
import { financeService } from '@/services/finance.service';

interface Expense {
  id: string;
  expenseDate: string;
  description: string;
  amount: string;
  category: string;
}

export default function ExpensesPage() {
  const accessToken = useAuthStore((state) => state.accessToken);
  const [expenses, setExpenses] = useState<Expense[]>([]);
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
    expenseDate: getServerToday(),
    description: '',
    amount: '',
    category: '',
  });

  const columns: ColumnDef<Expense>[] = [
    {
      accessorKey: 'expenseDate',
      header: 'Tanggal',
      cell: ({ row }) => new Date(row.original.expenseDate).toLocaleDateString('id-ID'),
    },
    {
      accessorKey: 'description',
      header: 'Keterangan',
    },
    {
      accessorKey: 'amount',
      header: 'Jumlah',
      cell: ({ row }) => `Rp ${Number(row.original.amount).toLocaleString('id-ID')}`,
    },
    {
      accessorKey: 'category',
      header: 'Kategori',
    },
  ];

  const loadData = async () => {
    if (!accessToken) return;

    setLoading(true);
    try {
      const result = await financeService.getExpenses({ from: startDate, to: endDate }, accessToken || undefined);
      setExpenses(result.data);
    } catch (error) {
      toast.error('Gagal memuat data biaya');
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [accessToken]);

  useRefreshOnFocus(loadData);

  const handleAdd = () => {
    setFormData({
      expenseDate: getServerToday(),
      description: '',
      amount: '',
      category: '',
    });
    setDialogOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken) return;

    setSaving(true);
    try {
      await financeService.createExpense({
        description: formData.description,
        amount: Number(formData.amount),
        category: formData.category,
      }, accessToken || undefined);

      toast.success('Biaya berhasil disimpan');
      setDialogOpen(false);
      loadData();
    } catch (error) {
      toast.error('Gagal menyimpan biaya');
      console.error(error);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!accessToken) return;
    if (!confirm('Hapus biaya ini?')) return;

    try {
      await financeService.deleteExpense(id, accessToken || undefined);
      toast.success('Biaya berhasil dihapus');
      loadData();
    } catch (error) {
      toast.error('Gagal menghapus biaya');
      console.error(error);
    }
  };

  return (
    <div className="relative p-6 space-y-4">
      {saving && <SavingOverlay message="Menyimpan biaya..." />}
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Biaya Operasional / Expenses</h1>
      </div>

      {/* Add Button */}
      <Button onClick={handleAdd}>
        <Plus className="mr-2 h-4 w-4" />
        Tambah Biaya (F2)
      </Button>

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
          Cari
        </Button>
      </div>

      {/* Expenses Grid */}
      <DataTable
        columns={columns}
        data={expenses}
        loading={loading}
      />

      {/* Add Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Tambah Biaya Operasional</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <Label htmlFor="expenseDate">Tanggal</Label>
              <Input
                id="expenseDate"
                type="date"
                value={formData.expenseDate}
                onChange={(e) => setFormData({ ...formData, expenseDate: e.target.value })}
                required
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
              <Label htmlFor="category">Kategori</Label>
              <Input
                id="category"
                value={formData.category}
                onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                required
              />
            </div>

            <Button type="submit" className="w-full">Simpan</Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
