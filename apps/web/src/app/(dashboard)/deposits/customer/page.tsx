'use client';

import { useState, useEffect } from 'react';
import { ColumnDef } from '@tanstack/react-table';
import { Plus } from 'lucide-react';
import { toast } from 'sonner';
import { DataTable } from '@/components/shared/data-table';
import { useRefreshOnFocus } from '@/components/window-manager/window-context';
import { SavingOverlay } from '@/components/shared/saving-overlay';
import { ComboboxSearch } from '@/components/shared/combobox-search';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { useAuthStore } from '@/hooks/use-auth';
import { useHotkeys } from '@/hooks/use-hotkeys';
import { usePrintServer } from '@/hooks/use-print-server';
import { getServerToday } from '@/lib/server-time';
import { financeService } from '@/services/finance.service';
import { customersService } from '@/services/customers.service';
import { settingsService } from '@/services/settings.service';

interface CustomerDeposit {
  id: string;
  receiptNumber: string;
  depositDate: string;
  creditAmount: string;
  debitAmount: string;
  notes?: string;
}

export default function CustomerDepositsPage() {
  const accessToken = useAuthStore((state) => state.accessToken);
  const [deposits, setDeposits] = useState<CustomerDeposit[]>([]);
  const [balance, setBalance] = useState<number>(0);
  const [loading, setLoading] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [saving, setSaving] = useState(false);

  // Form state
  const [formData, setFormData] = useState({
    creditAmount: '',
    debitAmount: '',
    notes: '',
  });

  const { print, isConnected } = usePrintServer();

  useHotkeys({
    f2: () => { if (selectedCustomerId) handleAdd(); },
    f7: async () => {
      if (!accessToken || deposits.length === 0) {
        toast.info('Tidak ada data deposit');
        return;
      }
      try {
        const info = await settingsService.getCompanyInfo(accessToken);
        const depositData = {
          companyName: info.company_name || 'POS GROSIR 6.0',
          companyAddress: info.company_address || '',
          receiptNumber: `DP-${Date.now()}`,
          depositDate: getServerToday(),
          customerName: '',
          customerCode: '',
          amount: balance,
          previousBalance: 0,
          newBalance: balance,
          operator: '',
        };
        if (isConnected) {
          print('deposit-receipt', depositData);
          toast.success('Mencetak struk deposit...');
        } else {
          toast.info('Print server tidak terhubung');
        }
      } catch {
        toast.error('Gagal mencetak');
      }
    },
    escape: () => dialogOpen ? setDialogOpen(false) : false,
  });

  const columns: ColumnDef<CustomerDeposit>[] = [
    {
      accessorKey: 'receiptNumber',
      header: 'No Kuitansi',
    },
    {
      accessorKey: 'depositDate',
      header: 'Tanggal',
      cell: ({ row }) => new Date(row.original.depositDate).toLocaleDateString('id-ID'),
    },
    {
      accessorKey: 'creditAmount',
      header: 'Kredit',
      cell: ({ row }) => Number(row.original.creditAmount) > 0
        ? `Rp ${Number(row.original.creditAmount).toLocaleString('id-ID')}`
        : '-',
    },
    {
      accessorKey: 'debitAmount',
      header: 'Debit',
      cell: ({ row }) => Number(row.original.debitAmount) > 0
        ? `Rp ${Number(row.original.debitAmount).toLocaleString('id-ID')}`
        : '-',
    },
    {
      accessorKey: 'notes',
      header: 'Keterangan',
    },
  ];

  const loadData = async (customerId: string) => {
    if (!accessToken || !customerId) return;

    setLoading(true);
    try {
      const result = await financeService.getCustomerDeposits(customerId, accessToken || undefined);
      setDeposits(result.data);
      setBalance(result.balance);
    } catch (error) {
      toast.error('Gagal memuat data deposit pelanggan');
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (selectedCustomerId) {
      loadData(selectedCustomerId);
    }
  }, [selectedCustomerId, accessToken]);

  useRefreshOnFocus(() => {
    if (selectedCustomerId) loadData(selectedCustomerId);
  });

  const fetchCustomers = async (search: string) => {
    if (!accessToken) return [];
    try {
      const result = await customersService.getCustomers({ search }, accessToken || undefined);
      return result.data.map((c: any) => ({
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
      creditAmount: '',
      debitAmount: '',
      notes: '',
    });
    setDialogOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken || !selectedCustomerId) return;

    setSaving(true);
    try {
      await financeService.createCustomerDeposit({
        customerId: selectedCustomerId,
        creditAmount: Number(formData.creditAmount) || 0,
        debitAmount: Number(formData.debitAmount) || 0,
        notes: formData.notes,
      }, accessToken || undefined);

      toast.success('Deposit pelanggan berhasil disimpan');
      setDialogOpen(false);
      loadData(selectedCustomerId);
    } catch (error) {
      toast.error('Gagal menyimpan deposit pelanggan');
      console.error(error);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="relative p-6 space-y-4">
      {saving && <SavingOverlay message="Menyimpan deposit..." />}
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Deposit Pelanggan / Customer Deposits</h1>
      </div>

      {/* Customer Selector */}
      <div className="p-4 border rounded-lg bg-muted/50">
        <Label htmlFor="customer">Pilih Pelanggan</Label>
        <ComboboxSearch
          placeholder="Pilih Pelanggan"
          fetchFn={fetchCustomers}
          onChange={setSelectedCustomerId}
          value={selectedCustomerId}
        />
      </div>

      {selectedCustomerId && (
        <>
          {/* Add Button */}
          <Button onClick={handleAdd}>
            <Plus className="mr-2 h-4 w-4" />
            Tambah Deposit (F2)
          </Button>

          {/* Deposits Grid */}
          <DataTable
            columns={columns}
            data={deposits}
            loading={loading}
          />

          {/* Balance Display */}
          <div className="border rounded-lg p-6 bg-muted/30">
            <div className="flex justify-between items-center">
              <span className="text-xl font-bold">Saldo Deposit:</span>
              <span className="text-3xl font-bold text-blue-600">
                Rp {Number(balance).toLocaleString('id-ID')}
              </span>
            </div>
          </div>
        </>
      )}

      {/* Add Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Tambah Deposit Pelanggan</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <Label htmlFor="creditAmount">Kredit (Deposit Masuk)</Label>
              <Input
                id="creditAmount"
                type="number"
                value={formData.creditAmount}
                onChange={(e) => setFormData({ ...formData, creditAmount: e.target.value })}
                min="0"
              />
            </div>

            <div>
              <Label htmlFor="debitAmount">Debit (Deposit Keluar)</Label>
              <Input
                id="debitAmount"
                type="number"
                value={formData.debitAmount}
                onChange={(e) => setFormData({ ...formData, debitAmount: e.target.value })}
                min="0"
              />
            </div>

            <div>
              <Label htmlFor="notes">Keterangan</Label>
              <Input
                id="notes"
                value={formData.notes}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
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
