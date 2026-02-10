'use client';

import { useState, useEffect, useCallback } from 'react';
import { toast } from 'sonner';
import { useAuthStore } from '@/hooks/use-auth';
import { useHotkeys } from '@/hooks/use-hotkeys';
import { paymentsService, type OutstandingInvoice } from '@/services/payments.service';
import { customersService } from '@/services/customers.service';
import { ComboboxSearch } from '@/components/shared/combobox-search';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';

export default function ReceivablesPage() {
  const accessToken = useAuthStore((s) => s.accessToken);
  const [invoices, setInvoices] = useState<OutstandingInvoice[]>([]);
  const [customerId, setCustomerId] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState<OutstandingInvoice | null>(null);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().slice(0, 10));
  const [paymentNotes, setPaymentNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useHotkeys({
    f7: () => toast.info('Cetak belum tersedia'),
    escape: () => selectedInvoice ? closePaymentDialog() : undefined,
  });

  useEffect(() => {
    if (!accessToken) return;
    loadInvoices();
  }, [accessToken, customerId]);

  const loadInvoices = async () => {
    setLoading(true);
    try {
      const res = await paymentsService.getOutstandingAr(
        { limit: 100, search: customerId || undefined },
        accessToken || ''
      );
      setInvoices(res.data);
    } catch {
      toast.error('Gagal memuat data piutang');
    } finally {
      setLoading(false);
    }
  };

  const fetchCustomers = useCallback(async (search: string) => {
    try {
      const res = await customersService.getCustomers({ search, limit: 20 }, accessToken || '');
      return res.data.map((c) => ({
        value: c.id,
        label: `${c.code} - ${c.name}`,
      }));
    } catch {
      return [];
    }
  }, [accessToken]);

  const openPaymentDialog = (invoice: OutstandingInvoice) => {
    setSelectedInvoice(invoice);
    setPaymentAmount(Number(invoice.remaining).toFixed(0));
    setPaymentDate(new Date().toISOString().slice(0, 10));
    setPaymentNotes('');
  };

  const closePaymentDialog = () => {
    setSelectedInvoice(null);
    setPaymentAmount('');
    setPaymentNotes('');
  };

  const handlePayment = async () => {
    if (!selectedInvoice || !accessToken) return;
    const amount = parseFloat(paymentAmount);
    if (isNaN(amount) || amount <= 0) {
      toast.error('Jumlah pembayaran tidak valid');
      return;
    }
    if (amount > Number(selectedInvoice.remaining)) {
      toast.error('Jumlah pembayaran melebihi sisa piutang');
      return;
    }
    setSaving(true);
    try {
      const result = await paymentsService.payReceivable(
        {
          saleHeaderId: selectedInvoice.id,
          paymentDate,
          amount,
          notes: paymentNotes || undefined,
        },
        accessToken
      );
      toast.success(result.isFullyPaid ? 'Piutang lunas' : 'Pembayaran berhasil');
      closePaymentDialog();
      loadInvoices();
    } catch {
      toast.error('Gagal memproses pembayaran');
    } finally {
      setSaving(false);
    }
  };

  const formatCurrency = (val: string | number) => {
    return `Rp ${Number(val).toLocaleString('id-ID')}`;
  };

  const totalOutstanding = invoices.reduce((sum, inv) => sum + Number(inv.remaining), 0);

  const getStatusBadge = (remaining: string) => {
    const rem = Number(remaining);
    if (rem === 0) return <Badge variant="default">Lunas</Badge>;
    return <Badge variant="destructive">Belum Lunas</Badge>;
  };

  return (
    <div className="flex h-full flex-col gap-4 p-4">
      <h1 className="text-xl font-bold">Piutang (Accounts Receivable)</h1>

      {/* Filter */}
      <div className="flex gap-2 items-end">
        <div className="flex-1">
          <Label>Filter Pelanggan (Opsional)</Label>
          <ComboboxSearch
            placeholder="Semua Pelanggan"
            fetchFn={fetchCustomers}
            onChange={setCustomerId}
            value={customerId || undefined}
          />
        </div>
        <Button onClick={loadInvoices} disabled={loading}>
          {loading ? 'Memuat...' : 'Refresh'}
        </Button>
      </div>

      {/* Outstanding Invoices Grid */}
      <div className="flex-1 overflow-auto rounded-md border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 sticky top-0">
            <tr>
              <th className="p-2 text-left">No Faktur</th>
              <th className="p-2 text-left">Tanggal</th>
              <th className="p-2 text-left">Pelanggan</th>
              <th className="p-2 text-right">Total</th>
              <th className="p-2 text-right">Terbayar</th>
              <th className="p-2 text-right">Sisa</th>
              <th className="p-2 text-left">Jatuh Tempo</th>
              <th className="p-2 text-center">Status</th>
              <th className="p-2 text-center">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {invoices.length === 0 ? (
              <tr>
                <td colSpan={9} className="p-4 text-center text-muted-foreground">
                  {loading ? 'Memuat...' : 'Tidak ada piutang'}
                </td>
              </tr>
            ) : (
              invoices.map((inv) => (
                <tr key={inv.id} className="border-t hover:bg-muted/50">
                  <td className="p-2 font-mono text-xs">{inv.invoiceNumber}</td>
                  <td className="p-2">{new Date(inv.date).toLocaleDateString('id-ID')}</td>
                  <td className="p-2">{inv.customer?.name || '-'}</td>
                  <td className="p-2 text-right">{formatCurrency(inv.total)}</td>
                  <td className="p-2 text-right">{formatCurrency(inv.paid)}</td>
                  <td className="p-2 text-right font-semibold">{formatCurrency(inv.remaining)}</td>
                  <td className="p-2">{inv.dueDate ? new Date(inv.dueDate).toLocaleDateString('id-ID') : '-'}</td>
                  <td className="p-2 text-center">{getStatusBadge(inv.remaining)}</td>
                  <td className="p-2 text-center">
                    {Number(inv.remaining) > 0 && (
                      <Button size="sm" onClick={() => openPaymentDialog(inv)}>
                        Bayar
                      </Button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Total Outstanding Summary */}
      <div className="rounded-md border bg-muted/30 p-4">
        <div className="text-lg font-bold text-center">
          Total Piutang Belum Lunas: <span className="text-2xl text-destructive">{formatCurrency(totalOutstanding)}</span>
        </div>
      </div>

      {/* Payment Dialog */}
      <Dialog open={!!selectedInvoice} onOpenChange={(open) => !open && closePaymentDialog()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Pembayaran Piutang</DialogTitle>
          </DialogHeader>
          {selectedInvoice && (
            <div className="space-y-4">
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">No Faktur:</span>
                  <span className="font-mono font-semibold">{selectedInvoice.invoiceNumber}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Pelanggan:</span>
                  <span>{selectedInvoice.customer?.name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Total:</span>
                  <span>{formatCurrency(selectedInvoice.total)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Terbayar:</span>
                  <span>{formatCurrency(selectedInvoice.paid)}</span>
                </div>
                <div className="flex justify-between border-t pt-2">
                  <span className="font-semibold">Sisa:</span>
                  <span className="font-bold text-lg text-destructive">{formatCurrency(selectedInvoice.remaining)}</span>
                </div>
              </div>
              <div className="space-y-2">
                <Label>Tanggal Pembayaran</Label>
                <Input
                  type="date"
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label>Jumlah Bayar</Label>
                <Input
                  type="number"
                  value={paymentAmount}
                  onChange={(e) => setPaymentAmount(e.target.value)}
                  placeholder="0"
                />
              </div>
              <div className="space-y-2">
                <Label>Keterangan (Opsional)</Label>
                <Input
                  value={paymentNotes}
                  onChange={(e) => setPaymentNotes(e.target.value)}
                  placeholder="Catatan pembayaran"
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={closePaymentDialog}>
              Batal
            </Button>
            <Button onClick={handlePayment} disabled={saving}>
              {saving ? 'Memproses...' : 'Bayar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
