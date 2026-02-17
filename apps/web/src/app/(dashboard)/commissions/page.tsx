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
import { salesmanService } from '@/services/salesman.service';
import { settingsService } from '@/services/settings.service';

interface Commission {
  id: string;
  referenceNo: string;
  paymentDate: string;
  salesman?: { name: string };
  amount: string;
}

export default function CommissionsPage() {
  const accessToken = useAuthStore((state) => state.accessToken);
  const [commissions, setCommissions] = useState<Commission[]>([]);
  const [loading, setLoading] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const { print, isConnected } = usePrintServer();

  // Form state
  const [formData, setFormData] = useState({
    paymentDate: getServerToday(),
    salesmanId: '',
    amount: '',
  });

  useHotkeys({
    f7: async () => {
      if (commissions.length === 0) {
        toast.info('Tidak ada data komisi');
        return;
      }
      try {
        const info = await settingsService.getCompanyInfo(accessToken || '');
        const commissionData = {
          companyName: info.company_name || 'POS GROSIR 6.0',
          companyAddress: info.company_address || '',
          receiptNumber: `KK-${Date.now()}`,
          paymentDate: getServerToday(),
          salesmanName: commissions[0]?.salesman?.name || '',
          salesmanCode: '',
          periodFrom: '',
          periodTo: '',
          totalSales: 0,
          commissionRate: 0,
          commissionAmount: commissions.reduce((sum, c) => sum + Number(c.amount), 0),
          operator: '',
        };
        if (isConnected) {
          print('commission-receipt', commissionData);
          toast.success('Mencetak kwitansi komisi...');
        } else {
          window.print();
        }
      } catch {
        toast.error('Gagal mencetak');
      }
    },
    escape: () => dialogOpen ? setDialogOpen(false) : false,
  });

  const columns: ColumnDef<Commission>[] = [
    {
      accessorKey: 'referenceNo',
      header: 'No Referensi',
    },
    {
      accessorKey: 'paymentDate',
      header: 'Tanggal',
      cell: ({ row }) => new Date(row.original.paymentDate).toLocaleDateString('id-ID'),
    },
    {
      accessorKey: 'salesman',
      header: 'Salesman',
      cell: ({ row }) => row.original.salesman?.name || '-',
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
      const result = await financeService.getCommissions(undefined, accessToken || undefined);
      setCommissions(result.data);
    } catch (error) {
      toast.error('Gagal memuat data komisi');
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [accessToken]);

  useRefreshOnFocus(loadData);

  const fetchSalesman = async (search: string) => {
    if (!accessToken) return [];
    try {
      const result = await salesmanService.getSalesman({ search }, accessToken || undefined);
      return result.data.map((s: any) => ({
        value: s.id,
        label: `${s.code} - ${s.name}`,
      }));
    } catch (error) {
      console.error(error);
      return [];
    }
  };

  const handleAdd = () => {
    setFormData({
      paymentDate: getServerToday(),
      salesmanId: '',
      amount: '',
    });
    setDialogOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken) return;

    setSaving(true);
    try {
      await financeService.createCommission({
        salesmanId: formData.salesmanId,
        amount: Number(formData.amount),
      }, accessToken || undefined);

      toast.success('Komisi berhasil disimpan');
      setDialogOpen(false);
      loadData();
    } catch (error) {
      toast.error('Gagal menyimpan komisi');
      console.error(error);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="relative p-6 space-y-4">
      {saving && <SavingOverlay message="Menyimpan komisi..." />}
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Komisi Salesman / Commission Payments</h1>
      </div>

      {/* Add Button */}
      <Button onClick={handleAdd}>
        <Plus className="mr-2 h-4 w-4" />
        Tambah Komisi (F2)
      </Button>

      {/* Commissions Grid */}
      <DataTable
        columns={columns}
        data={commissions}
        loading={loading}
      />

      {/* Add Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Tambah Pembayaran Komisi</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <Label htmlFor="paymentDate">Tanggal Pembayaran</Label>
              <Input
                id="paymentDate"
                type="date"
                value={formData.paymentDate}
                onChange={(e) => setFormData({ ...formData, paymentDate: e.target.value })}
                required
              />
            </div>

            <div>
              <Label htmlFor="salesman">Salesman</Label>
              <ComboboxSearch
                placeholder="Pilih Salesman"
                fetchFn={fetchSalesman}
                onChange={(value) => setFormData({ ...formData, salesmanId: value })}
                value={formData.salesmanId}
              />
            </div>

            <div>
              <Label htmlFor="amount">Jumlah Komisi</Label>
              <Input
                id="amount"
                type="number"
                value={formData.amount}
                onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                required
                min="0"
              />
            </div>

            <Button type="submit" className="w-full" disabled={!formData.salesmanId}>
              Simpan
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
