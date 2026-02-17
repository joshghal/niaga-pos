'use client';

import { useState, useEffect } from 'react';
import { ColumnDef } from '@tanstack/react-table';
import { Plus } from 'lucide-react';
import { toast } from 'sonner';
import { DataTable } from '@/components/shared/data-table';
import { useRefreshOnFocus } from '@/components/window-manager/window-context';
import { SavingOverlay } from '@/components/shared/saving-overlay';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { useAuthStore } from '@/hooks/use-auth';
import { getServerToday } from '@/lib/server-time';
import { financeService } from '@/services/finance.service';

interface CashierDeposit {
  id: string;
  referenceNo: string;
  depositDate: string;
  cashierName?: string;
  amount: string;
}

export default function CashierDepositsPage() {
  const accessToken = useAuthStore((state) => state.accessToken);
  const [deposits, setDeposits] = useState<CashierDeposit[]>([]);
  const [loading, setLoading] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  // Form state
  const [formData, setFormData] = useState({
    depositDate: getServerToday(),
    cashierName: '',
    amount: '',
  });

  const columns: ColumnDef<CashierDeposit>[] = [
    {
      accessorKey: 'referenceNo',
      header: 'No Referensi',
    },
    {
      accessorKey: 'depositDate',
      header: 'Tanggal',
      cell: ({ row }) => new Date(row.original.depositDate).toLocaleDateString('id-ID'),
    },
    {
      accessorKey: 'cashierName',
      header: 'Kasir',
    },
    {
      accessorKey: 'amount',
      header: 'Jumlah',
      cell: ({ row }) => `Rp ${Number(row.original.amount).toLocaleString('id-ID')}`,
    },
  ];

  const loadData = async () => {
    if (!accessToken) return;

    setLoading(true);
    try {
      const result = await financeService.getCashierDeposits(undefined, accessToken || undefined);
      setDeposits(result.data);
    } catch (error) {
      toast.error('Gagal memuat data setoran kasir');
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
      depositDate: getServerToday(),
      cashierName: '',
      amount: '',
    });
    setDialogOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken) return;

    setSaving(true);
    try {
      await financeService.createCashierDeposit({
        cashierName: formData.cashierName,
        amount: Number(formData.amount),
      }, accessToken || undefined);

      toast.success('Setoran kasir berhasil disimpan');
      setDialogOpen(false);
      loadData();
    } catch (error) {
      toast.error('Gagal menyimpan setoran kasir');
      console.error(error);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="relative p-6 space-y-4">
      {saving && <SavingOverlay message="Menyimpan setoran..." />}
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Setoran Kasir / Cashier Deposits</h1>
      </div>

      {/* Add Button */}
      <Button onClick={handleAdd}>
        <Plus className="mr-2 h-4 w-4" />
        Tambah Setoran (F2)
      </Button>

      {/* Deposits Grid */}
      <DataTable
        columns={columns}
        data={deposits}
        loading={loading}
      />

      {/* Add Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Tambah Setoran Kasir</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <Label htmlFor="depositDate">Tanggal Setoran</Label>
              <Input
                id="depositDate"
                type="date"
                value={formData.depositDate}
                onChange={(e) => setFormData({ ...formData, depositDate: e.target.value })}
                required
              />
            </div>

            <div>
              <Label htmlFor="cashierName">Nama Kasir</Label>
              <Input
                id="cashierName"
                value={formData.cashierName}
                onChange={(e) => setFormData({ ...formData, cashierName: e.target.value })}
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

            <Button type="submit" className="w-full">Simpan</Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
