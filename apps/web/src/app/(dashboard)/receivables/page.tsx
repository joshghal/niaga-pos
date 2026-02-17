'use client';

import { useState, useEffect, useCallback } from 'react';
import { toast } from 'sonner';
import { useAuthStore } from '@/hooks/use-auth';
import { useHotkeys } from '@/hooks/use-hotkeys';
import { usePrintServer } from '@/hooks/use-print-server';
import { getServerToday } from '@/lib/server-time';
import { paymentsService, type OutstandingInvoice } from '@/services/payments.service';
import { settingsService } from '@/services/settings.service';
import { useRefreshOnFocus } from '@/components/window-manager/window-context';
import { customersService } from '@/services/customers.service';
import { ComboboxSearch } from '@/components/shared/combobox-search';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { SavingOverlay } from '@/components/shared/saving-overlay';

export default function ReceivablesPage() {
  const accessToken = useAuthStore((s) => s.accessToken);
  const [invoices, setInvoices] = useState<OutstandingInvoice[]>([]);
  const [customerId, setCustomerId] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState<OutstandingInvoice | null>(null);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentDate, setPaymentDate] = useState(getServerToday());
  const [paymentNotes, setPaymentNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('tunai');
  const [bankName, setBankName] = useState('');
  const [giroNumber, setGiroNumber] = useState('');
  const [giroDueDate, setGiroDueDate] = useState('');
  const [saving, setSaving] = useState(false);
  const [multiPayOpen, setMultiPayOpen] = useState(false);
  const [multiAllocations, setMultiAllocations] = useState<Record<string, number>>({});
  const [multiPaymentDate, setMultiPaymentDate] = useState(getServerToday());
  const [multiPaymentMethod, setMultiPaymentMethod] = useState('tunai');
  const [batchConfirmOpen, setBatchConfirmOpen] = useState(false);

  const { print, isConnected } = usePrintServer();

  const handlePrintKwitansi = useCallback(async (invoice: OutstandingInvoice) => {
    if (!accessToken) return;
    try {
      const info = await settingsService.getCompanyInfo(accessToken);
      const kwitansiData = {
        companyName: info.company_name || 'POS GROSIR 6.0',
        companyAddress: info.company_address || '',
        receiptNumber: `KP-${Date.now()}`,
        receiptDate: getServerToday(),
        customerName: invoice.customer?.name || '',
        type: 'receivable',
        invoiceNumber: invoice.invoiceNumber,
        invoiceTotal: Number(invoice.total),
        paidAmount: Number(invoice.paid) || 0,
        remaining: Number(invoice.remaining),
        paymentMethod: 'tunai',
        operator: '',
      };
      if (isConnected) {
        print('kwitansi-piutang', kwitansiData);
        toast.success('Mencetak kwitansi...');
      } else {
        toast.info('Print server tidak terhubung');
      }
    } catch {
      toast.error('Gagal mencetak kwitansi');
    }
  }, [accessToken, isConnected, print]);

  useHotkeys({
    f7: () => {
      if (selectedInvoice) {
        handlePrintKwitansi(selectedInvoice);
      } else {
        toast.info('Pilih faktur untuk dicetak');
      }
    },
    escape: () => selectedInvoice ? closePaymentDialog() : false,
  });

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

  useEffect(() => {
    if (!accessToken) return;
    loadInvoices();
  }, [accessToken, customerId]);

  useRefreshOnFocus(loadInvoices);

  const fetchCustomers = useCallback(async (search: string) => {
    try {
      const res = await customersService.getCustomers({ search, limit: 20 }, accessToken || '');
      return (res?.data ?? []).map((c) => ({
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
    setPaymentDate(getServerToday());
    setPaymentNotes('');
    setPaymentMethod('tunai');
    setBankName('');
    setGiroNumber('');
    setGiroDueDate('');
  };

  const closePaymentDialog = () => {
    setSelectedInvoice(null);
    setPaymentAmount('');
    setPaymentNotes('');
    setPaymentMethod('tunai');
    setBankName('');
    setGiroNumber('');
    setGiroDueDate('');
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
          amount,
          notes: paymentNotes || undefined,
          paymentMethod: paymentMethod || undefined,
          bankName: paymentMethod === 'transfer' ? bankName : undefined,
          giroNumber: paymentMethod === 'giro' ? giroNumber : undefined,
          giroDueDate: paymentMethod === 'giro' ? giroDueDate : undefined,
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

  const handleMultiPay = async () => {
    if (!accessToken) return;
    const allocations = Object.entries(multiAllocations)
      .filter(([, amount]) => amount > 0)
      .map(([saleHeaderId, amount]) => ({ saleHeaderId, amount }));
    if (allocations.length === 0) {
      toast.error('Pilih minimal 1 faktur');
      return;
    }
    setSaving(true);
    try {
      await paymentsService.payReceivableMulti(
        { paymentMethod: multiPaymentMethod, allocations },
        accessToken,
      );
      toast.success('Pembayaran multi-faktur berhasil');
      setMultiPayOpen(false);
      setMultiAllocations({});
      loadInvoices();
    } catch {
      toast.error('Gagal memproses pembayaran multi');
    } finally {
      setSaving(false);
    }
  };

  const handleBatchSettle = async () => {
    if (!customerId || !accessToken) {
      toast.error('Pilih pelanggan terlebih dahulu');
      return;
    }
    setSaving(true);
    try {
      await paymentsService.batchSettleReceivables(
        { customerId },
        accessToken,
      );
      toast.success('Semua piutang pelanggan dilunaskan');
      setBatchConfirmOpen(false);
      loadInvoices();
    } catch {
      toast.error('Gagal melunaskan semua piutang');
    } finally {
      setSaving(false);
    }
  };

  const openMultiPay = () => {
    const allocs: Record<string, number> = {};
    invoices.forEach((inv) => { allocs[inv.id] = 0; });
    setMultiAllocations(allocs);
    setMultiPayOpen(true);
  };

  const autoAllocate = (totalAmount: number) => {
    const allocs: Record<string, number> = {};
    let remaining = totalAmount;
    const sorted = [...invoices].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    for (const inv of sorted) {
      const invRemaining = Number(inv.remaining);
      if (remaining <= 0) { allocs[inv.id] = 0; continue; }
      const allocAmt = Math.min(remaining, invRemaining);
      allocs[inv.id] = allocAmt;
      remaining -= allocAmt;
    }
    setMultiAllocations(allocs);
  };

  const totalOutstanding = invoices.reduce((sum, inv) => sum + Number(inv.remaining), 0);

  const getStatusBadge = (remaining: string) => {
    const rem = Number(remaining);
    if (rem === 0) return <Badge variant="default">Lunas</Badge>;
    return <Badge variant="destructive">Belum Lunas</Badge>;
  };

  return (
    <div className="relative flex h-full flex-col gap-4 p-4">
      {saving && <SavingOverlay message="Menyimpan pembayaran..." />}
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
        <Button variant="outline" onClick={openMultiPay} disabled={invoices.length === 0}>
          Bayar Multi
        </Button>
        <Button variant="outline" onClick={() => setBatchConfirmOpen(true)} disabled={!customerId}>
          Lunaskan Semua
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

      {/* Multi-Payment Dialog */}
      <Dialog open={multiPayOpen} onOpenChange={(open) => !open && setMultiPayOpen(false)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Bayar Multi-Faktur</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="flex gap-2">
              <div className="flex-1 space-y-1">
                <Label>Tanggal Bayar</Label>
                <Input type="date" value={multiPaymentDate} onChange={(e) => setMultiPaymentDate(e.target.value)} />
              </div>
              <div className="flex-1 space-y-1">
                <Label>Metode</Label>
                <Select value={multiPaymentMethod} onValueChange={setMultiPaymentMethod}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="tunai">Tunai</SelectItem>
                    <SelectItem value="transfer">Transfer</SelectItem>
                    <SelectItem value="credit_card">Kartu Kredit</SelectItem>
                    <SelectItem value="debit_card">Kartu Debit</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="flex gap-2 items-end">
              <div className="flex-1 space-y-1">
                <Label>Alokasi Otomatis (Total)</Label>
                <Input type="number" placeholder="Jumlah total" id="auto-alloc-input" />
              </div>
              <Button size="sm" onClick={() => {
                const el = document.getElementById('auto-alloc-input') as HTMLInputElement;
                autoAllocate(Number(el?.value || 0));
              }}>Alokasi</Button>
            </div>
            <div className="max-h-64 overflow-auto rounded border">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 sticky top-0">
                  <tr>
                    <th className="p-2 text-left">No Faktur</th>
                    <th className="p-2 text-right">Sisa</th>
                    <th className="p-2 text-right">Bayar</th>
                  </tr>
                </thead>
                <tbody>
                  {invoices.map((inv) => (
                    <tr key={inv.id} className="border-t">
                      <td className="p-2 font-mono text-xs">{inv.invoiceNumber}</td>
                      <td className="p-2 text-right">{formatCurrency(inv.remaining)}</td>
                      <td className="p-2">
                        <Input
                          type="number"
                          min="0"
                          max={Number(inv.remaining)}
                          value={multiAllocations[inv.id] || ''}
                          onChange={(e) => setMultiAllocations((prev) => ({ ...prev, [inv.id]: Number(e.target.value) }))}
                          className="h-8 w-28 text-right"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="text-right text-sm font-semibold">
              Total Bayar: {formatCurrency(Object.values(multiAllocations).reduce((s, v) => s + v, 0))}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setMultiPayOpen(false)}>Batal</Button>
            <Button onClick={handleMultiPay} disabled={saving}>{saving ? 'Memproses...' : 'Bayar'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Batch Settle Dialog */}
      <Dialog open={batchConfirmOpen} onOpenChange={(open) => !open && setBatchConfirmOpen(false)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Lunaskan Semua Piutang</DialogTitle>
          </DialogHeader>
          <p className="text-sm">Yakin ingin melunaskan semua piutang pelanggan ini? ({invoices.length} faktur, total {formatCurrency(totalOutstanding)})</p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBatchConfirmOpen(false)}>Batal</Button>
            <Button onClick={handleBatchSettle} disabled={saving}>{saving ? 'Memproses...' : 'Lunaskan'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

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
                <Label>Metode Pembayaran</Label>
                <Select value={paymentMethod} onValueChange={setPaymentMethod}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="tunai">Tunai</SelectItem>
                    <SelectItem value="transfer">Transfer</SelectItem>
                    <SelectItem value="giro">Giro</SelectItem>
                    <SelectItem value="deposit">Deposit</SelectItem>
                    <SelectItem value="credit_card">Kartu Kredit</SelectItem>
                    <SelectItem value="debit_card">Kartu Debit</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {paymentMethod === 'transfer' && (
                <div className="space-y-2">
                  <Label>Nama Bank</Label>
                  <Input
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    placeholder="Nama bank"
                  />
                </div>
              )}
              {paymentMethod === 'giro' && (
                <>
                  <div className="space-y-2">
                    <Label>Nomor Giro</Label>
                    <Input
                      value={giroNumber}
                      onChange={(e) => setGiroNumber(e.target.value)}
                      placeholder="Nomor giro"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Jatuh Tempo Giro</Label>
                    <Input
                      type="date"
                      value={giroDueDate}
                      onChange={(e) => setGiroDueDate(e.target.value)}
                    />
                  </div>
                </>
              )}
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
