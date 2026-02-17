'use client';

import { useState, useEffect } from 'react';
import { toast } from 'sonner';
import { useAuthStore } from '@/hooks/use-auth';
import { useHotkeys } from '@/hooks/use-hotkeys';
import { paymentsService, type Giro } from '@/services/payments.service';
import { useRefreshOnFocus } from '@/components/window-manager/window-context';
import { SavingOverlay } from '@/components/shared/saving-overlay';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';

type GiroType = 'receivable' | 'payable';

export default function GiroPage() {
  const accessToken = useAuthStore((s) => s.accessToken);
  const [giroType, setGiroType] = useState<GiroType>('receivable');
  const [giros, setGiros] = useState<Giro[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedGiro, setSelectedGiro] = useState<Giro | null>(null);
  const [bounceReason, setBounceReason] = useState('');
  const [bounceDialogOpen, setBounceDialogOpen] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  useHotkeys({
    f7: () => toast.info('Cetak belum tersedia'),
    escape: () => bounceDialogOpen ? closeBounceDialog() : false,
  });

  useEffect(() => {
    if (!accessToken) return;
    loadGiros();
  }, [accessToken, giroType]);

  const loadGiros = async () => {
    setLoading(true);
    try {
      const res =
        giroType === 'receivable'
          ? await paymentsService.getGirosReceivable({ limit: 100 }, accessToken || '')
          : await paymentsService.getGirosPayable({ limit: 100 }, accessToken || '');
      setGiros(res.data);
    } catch {
      toast.error('Gagal memuat data giro');
    } finally {
      setLoading(false);
    }
  };

  useRefreshOnFocus(loadGiros);

  const handleClear = async (giro: Giro) => {
    if (!confirm(`Cairkan giro ${giro.giroNumber}?`)) return;
    setProcessing(true);
    setSaving(true);
    try {
      if (giroType === 'receivable') {
        await paymentsService.clearGiroReceivable(giro.id, accessToken || '');
      } else {
        await paymentsService.clearGiroPayable(giro.id, accessToken || '');
      }
      toast.success('Giro berhasil dicairkan');
      loadGiros();
    } catch {
      toast.error('Gagal mencairkan giro');
    } finally {
      setProcessing(false);
      setSaving(false);
    }
  };

  const openBounceDialog = (giro: Giro) => {
    setSelectedGiro(giro);
    setBounceReason('');
    setBounceDialogOpen(true);
  };

  const closeBounceDialog = () => {
    setSelectedGiro(null);
    setBounceReason('');
    setBounceDialogOpen(false);
  };

  const handleBounce = async () => {
    if (!selectedGiro || !bounceReason.trim()) {
      toast.error('Alasan penolakan harus diisi');
      return;
    }
    setProcessing(true);
    setSaving(true);
    try {
      if (giroType === 'receivable') {
        await paymentsService.bounceGiroReceivable(selectedGiro.id, bounceReason, accessToken || '');
      } else {
        await paymentsService.bounceGiroPayable(selectedGiro.id, bounceReason, accessToken || '');
      }
      toast.success('Giro ditolak');
      closeBounceDialog();
      loadGiros();
    } catch {
      toast.error('Gagal menolak giro');
    } finally {
      setProcessing(false);
      setSaving(false);
    }
  };

  const formatCurrency = (val: string | number) => {
    return `Rp ${Number(val).toLocaleString('id-ID')}`;
  };

  const filteredGiros = giros.filter((giro) => {
    if (!dateFrom && !dateTo) return true;
    const dueDate = giro.dueDate.slice(0, 10);
    if (dateFrom && dueDate < dateFrom) return false;
    if (dateTo && dueDate > dateTo) return false;
    return true;
  });

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'cair':
        return <Badge variant="default" className="bg-green-600">Cair</Badge>;
      case 'tolak':
        return <Badge variant="destructive">Tolak</Badge>;
      default:
        return <Badge variant="secondary" className="bg-yellow-600">Belum Cair</Badge>;
    }
  };

  return (
    <div className="relative flex h-full flex-col gap-4 p-4">
      {saving && <SavingOverlay message="Menyimpan giro..." />}
      <h1 className="text-xl font-bold">Manajemen Giro</h1>

      {/* Date Range Filter */}
      <div className="flex items-center gap-2">
        <Label>Jatuh Tempo Dari:</Label>
        <Input
          type="date"
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
          className="w-[170px]"
          data-testid="giro-date-from"
        />
        <Label>Sampai:</Label>
        <Input
          type="date"
          value={dateTo}
          onChange={(e) => setDateTo(e.target.value)}
          className="w-[170px]"
          data-testid="giro-date-to"
        />
      </div>

      {/* Tabs */}
      <Tabs value={giroType} onValueChange={(v) => setGiroType(v as GiroType)}>
        <TabsList>
          <TabsTrigger value="receivable">Giro Piutang</TabsTrigger>
          <TabsTrigger value="payable">Giro Hutang</TabsTrigger>
        </TabsList>

        <TabsContent value="receivable" className="flex-1 flex flex-col gap-4 mt-4">
          <div className="flex justify-between">
            <div className="text-sm text-muted-foreground">
              Giro yang diterima dari pelanggan
            </div>
            <Button onClick={loadGiros} disabled={loading}>
              {loading ? 'Memuat...' : 'Refresh'}
            </Button>
          </div>
          <GiroTable
            giros={filteredGiros}
            loading={loading}
            onClear={handleClear}
            onBounce={openBounceDialog}
            processing={processing}
            formatCurrency={formatCurrency}
            getStatusBadge={getStatusBadge}
          />
        </TabsContent>

        <TabsContent value="payable" className="flex-1 flex flex-col gap-4 mt-4">
          <div className="flex justify-between">
            <div className="text-sm text-muted-foreground">
              Giro yang diberikan ke supplier
            </div>
            <Button onClick={loadGiros} disabled={loading}>
              {loading ? 'Memuat...' : 'Refresh'}
            </Button>
          </div>
          <GiroTable
            giros={filteredGiros}
            loading={loading}
            onClear={handleClear}
            onBounce={openBounceDialog}
            processing={processing}
            formatCurrency={formatCurrency}
            getStatusBadge={getStatusBadge}
          />
        </TabsContent>
      </Tabs>

      {/* Bounce Dialog */}
      <Dialog open={bounceDialogOpen} onOpenChange={(open) => !open && closeBounceDialog()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Tolak Giro</DialogTitle>
          </DialogHeader>
          {selectedGiro && (
            <div className="space-y-4">
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">No Giro:</span>
                  <span className="font-mono font-semibold">{selectedGiro.giroNumber}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Bank:</span>
                  <span>{selectedGiro.bankName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Jumlah:</span>
                  <span>{formatCurrency(selectedGiro.amount)}</span>
                </div>
              </div>
              <div className="space-y-2">
                <Label>Alasan Penolakan *</Label>
                <Input
                  value={bounceReason}
                  onChange={(e) => setBounceReason(e.target.value)}
                  placeholder="Masukkan alasan penolakan"
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={closeBounceDialog}>
              Batal
            </Button>
            <Button variant="destructive" onClick={handleBounce} disabled={processing}>
              {processing ? 'Memproses...' : 'Tolak'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

interface GiroTableProps {
  giros: Giro[];
  loading: boolean;
  onClear: (giro: Giro) => void;
  onBounce: (giro: Giro) => void;
  processing: boolean;
  formatCurrency: (val: string | number) => string;
  getStatusBadge: (status: string) => React.ReactNode;
}

function GiroTable({ giros, loading, onClear, onBounce, processing, formatCurrency, getStatusBadge }: GiroTableProps) {
  return (
    <div className="flex-1 overflow-auto rounded-md border">
      <table className="w-full text-sm">
        <thead className="bg-muted/50 sticky top-0">
          <tr>
            <th className="p-2 text-left">No Giro</th>
            <th className="p-2 text-left">Bank</th>
            <th className="p-2 text-right">Jumlah</th>
            <th className="p-2 text-left">Tgl Terbit</th>
            <th className="p-2 text-left">Jatuh Tempo</th>
            <th className="p-2 text-center">Status</th>
            <th className="p-2 text-center">Aksi</th>
          </tr>
        </thead>
        <tbody>
          {giros.length === 0 ? (
            <tr>
              <td colSpan={7} className="p-4 text-center text-muted-foreground">
                {loading ? 'Memuat...' : 'Tidak ada data giro'}
              </td>
            </tr>
          ) : (
            giros.map((giro) => (
              <tr key={giro.id} className="border-t hover:bg-muted/50">
                <td className="p-2 font-mono text-xs">{giro.giroNumber}</td>
                <td className="p-2">{giro.bankName}</td>
                <td className="p-2 text-right font-semibold">{formatCurrency(giro.amount)}</td>
                <td className="p-2">{new Date(giro.issueDate).toLocaleDateString('id-ID')}</td>
                <td className="p-2">{new Date(giro.dueDate).toLocaleDateString('id-ID')}</td>
                <td className="p-2 text-center">{getStatusBadge(giro.status)}</td>
                <td className="p-2 text-center">
                  {giro.status === 'belum_cair' && (
                    <div className="flex gap-1 justify-center">
                      <Button size="sm" onClick={() => onClear(giro)} disabled={processing}>
                        Cairkan
                      </Button>
                      <Button size="sm" variant="destructive" onClick={() => onBounce(giro)} disabled={processing}>
                        Tolak
                      </Button>
                    </div>
                  )}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
