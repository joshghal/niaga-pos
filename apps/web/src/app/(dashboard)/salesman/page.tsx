'use client';

import { useState, useEffect, useCallback, type ReactNode } from 'react';
import { toast } from 'sonner';
import { useAuthStore } from '@/hooks/use-auth';
import { salesmanService, Salesman, CommissionSummary } from '@/services/salesman.service';
import { useRefreshOnFocus } from '@/components/window-manager/window-context';
import { CRUDToolbar, FormMode } from '@/components/shared/crud-toolbar';
import { SpreadsheetGrid, ColDef, RowData } from '@/components/shared/spreadsheet-grid';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { SavingOverlay } from '@/components/shared/saving-overlay';

const PAGE_SIZE = 50;

const columns: ColDef[] = [
  { key: 'code', label: 'Kode', width: 100, frozen: true, type: 'text', required: true },
  { key: 'name', label: 'Nama', width: 200, frozen: true, type: 'text', required: true },
  { key: 'address', label: 'Alamat', width: 250, type: 'text' },
  { key: 'phone', label: 'Telepon', width: 130, type: 'text' },
  { key: 'commissionRate', label: 'Komisi%', width: 100, type: 'number', required: true },
];

function salesmanToRow(s: Salesman): RowData {
  return {
    _id: s.id,
    code: s.code,
    name: s.name,
    address: s.address || '',
    phone: s.phone || '',
    commissionRate: Number(s.commissionRate || 0),
  };
}

function emptyRow(): RowData {
  return { _id: '__new__', code: '', name: '', address: '', phone: '', commissionRate: 0 };
}

export default function SalesmanPage() {
  const { accessToken } = useAuthStore();
  const [rows, setRows] = useState<RowData[]>([]);
  const [selectedRowId, setSelectedRowId] = useState<string | null>(null);
  const [editingRowId, setEditingRowId] = useState<string | null>(null);
  const [editBuffer, setEditBuffer] = useState<RowData | null>(null);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [searchValue, setSearchValue] = useState('');
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [commissionSummary, setCommissionSummary] = useState<CommissionSummary | null>(null);
  const [commissionOpen, setCommissionOpen] = useState(false);

  const mode: FormMode = editingRowId ? (editingRowId === '__new__' ? 'add' : 'edit') : 'view';
  const selectedRow = rows.find((r) => r._id === selectedRowId);
  const isUmum = selectedRow?.code === '0000';

  const loadSalesman = useCallback(async (pageNum: number, append: boolean) => {
    try {
      if (append) setLoadingMore(true); else setLoading(true);
      const result = await salesmanService.getSalesman(
        { page: pageNum, limit: PAGE_SIZE, search: searchValue },
        accessToken || undefined,
      );
      const newRows = result.data.map(salesmanToRow);
      setRows((prev) => append ? [...prev, ...newRows] : newRows);
      setTotal(result.meta.total);
      setHasMore(pageNum < result.meta.totalPages);
      setPage(pageNum);
    } catch (error: any) {
      toast.error('Gagal memuat data salesman: ' + error.message);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [accessToken, searchValue]);

  useEffect(() => {
    loadSalesman(1, false);
  }, [searchValue]);

  useRefreshOnFocus(() => loadSalesman(1, false));

  const loadMore = useCallback(() => {
    if (!loadingMore && hasMore) loadSalesman(page + 1, true);
  }, [loadingMore, hasMore, page, loadSalesman]);

  const loadCommission = async (id: string) => {
    try {
      const summary = await salesmanService.getCommissionSummary(id, accessToken || undefined);
      setCommissionSummary(summary);
    } catch {
      setCommissionSummary(null);
    }
  };

  // ── CRUD handlers ──
  const handleAdd = () => {
    const newRow = emptyRow();
    setRows((prev) => [...prev, newRow]);
    setSelectedRowId('__new__');
    setEditingRowId('__new__');
    setEditBuffer({ ...newRow });
    setCommissionSummary(null);
  };

  const handleEdit = () => {
    if (!selectedRowId || selectedRowId === '__new__') return;
    const row = rows.find((r) => r._id === selectedRowId);
    if (!row) return;
    setEditingRowId(selectedRowId);
    setEditBuffer({ ...row });
  };

  const handleSave = async () => {
    if (!editBuffer) return;
    for (const col of columns) {
      if (col.required && !col.readOnly && !editBuffer[col.key] && editBuffer[col.key] !== 0) {
        toast.error(`${col.label} wajib diisi`);
        return;
      }
    }
    try {
      setSaving(true);
      const dto = {
        code: String(editBuffer.code),
        name: String(editBuffer.name),
        address: String(editBuffer.address || ''),
        phone: String(editBuffer.phone || ''),
        commissionRate: String(editBuffer.commissionRate),
      };
      if (editingRowId === '__new__') {
        await salesmanService.createSalesman(dto, accessToken || undefined);
        toast.success('Salesman berhasil ditambahkan');
      } else {
        await salesmanService.updateSalesman(editingRowId!, dto, accessToken || undefined);
        toast.success('Salesman berhasil diubah');
      }
      setEditingRowId(null);
      setEditBuffer(null);
      setSelectedRowId(null);
      loadSalesman(1, false);
    } catch (error: any) {
      toast.error('Gagal menyimpan salesman: ' + error.message);
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    if (editingRowId === '__new__') {
      setRows((prev) => prev.filter((r) => r._id !== '__new__'));
      setSelectedRowId(null);
    }
    setEditingRowId(null);
    setEditBuffer(null);
  };

  const handleDelete = async () => {
    if (!selectedRowId) return;
    const row = rows.find((r) => r._id === selectedRowId);
    if (row?.code === '0000') {
      toast.error('Salesman UMUM tidak dapat dihapus');
      setDeleteDialogOpen(false);
      return;
    }
    try {
      setLoading(true);
      await salesmanService.deleteSalesman(selectedRowId, accessToken || undefined);
      toast.success('Salesman berhasil dihapus');
      setSelectedRowId(null);
      setDeleteDialogOpen(false);
      loadSalesman(1, false);
    } catch (error: any) {
      toast.error('Gagal menghapus salesman: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSelectRow = (id: string) => {
    setSelectedRowId(id);
    if (id !== '__new__') loadCommission(id);
  };

  // UMUM protection: make code read-only when editing row with code === '0000'
  const renderCellOverride = (row: RowData, col: ColDef, editing: boolean): ReactNode | undefined => {
    if (editing && col.key === 'code' && row.code === '0000') {
      return (
        <span className="block truncate px-2 text-xs text-muted-foreground">
          {String(editBuffer?.code || row.code)}
        </span>
      );
    }
    return undefined;
  };

  return (
    <div className="relative flex h-full flex-col gap-1.5 p-3">
      {saving && <SavingOverlay message="Menyimpan data salesman..." />}
      <CRUDToolbar
        mode={mode}
        onAdd={handleAdd}
        onEdit={handleEdit}
        onSave={handleSave}
        onDelete={() => setDeleteDialogOpen(true)}
        onCancel={handleCancel}
        loading={loading}
        canEdit={!!selectedRowId && selectedRowId !== '__new__'}
        canDelete={!!selectedRowId && selectedRowId !== '__new__' && !isUmum}
        extraButtons={
          <Input
            placeholder="Cari kode, nama, atau telepon..."
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
            className="h-7 w-56 text-xs"
            disabled={!!editingRowId}
          />
        }
      />

      <div className="flex-1 overflow-hidden">
        <SpreadsheetGrid
          columns={columns}
          rows={rows}
          selectedRowId={selectedRowId}
          editingRowId={editingRowId}
          editBuffer={editBuffer}
          onSelectRow={handleSelectRow}
          onStartEdit={(id) => {
              setSelectedRowId(id);
              const row = rows.find((r) => r._id === id);
              if (row) { setEditingRowId(id); setEditBuffer({ ...row }); }
            }}
          onUpdateBuffer={(key, value) => setEditBuffer((prev) => prev ? { ...prev, [key]: value } : null)}
          onSaveRow={handleSave}
          onCancelEdit={handleCancel}
          onLoadMore={loadMore}
          loading={loading}
          hasMore={hasMore}
          loadingMore={loadingMore}
          renderCellOverride={renderCellOverride}
          infoBar={<span>{total} salesman</span>}
        />
      </div>

      {/* Commission summary collapsible panel */}
      {selectedRowId && selectedRowId !== '__new__' && (
        <div className="rounded-md border bg-muted/30">
          <button
            className="flex w-full items-center gap-2 px-3 py-2 text-sm font-semibold"
            onClick={() => setCommissionOpen((v) => !v)}
          >
            {commissionOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
            Ringkasan Komisi
          </button>
          {commissionOpen && (
            <div className="px-3 pb-3">
              {isUmum && (
                <div className="mb-2 rounded-md bg-yellow-50 border border-yellow-200 p-2">
                  <p className="text-xs text-yellow-800">
                    <strong>Catatan:</strong> Salesman UMUM (0000) tidak dapat dihapus atau diubah kodenya.
                  </p>
                </div>
              )}
              <div className="grid grid-cols-4 gap-3">
                <div className="space-y-1">
                  <Label className="text-muted-foreground text-xs">Rate Komisi</Label>
                  <div className="rounded-md bg-muted px-3 py-2 text-sm font-semibold">
                    {Number(selectedRow?.commissionRate || 0)}%
                  </div>
                </div>
                {commissionSummary ? (
                  <>
                    <div className="space-y-1">
                      <Label className="text-muted-foreground text-xs">Total Penjualan</Label>
                      <div className="rounded-md bg-muted px-3 py-2 text-sm font-semibold">
                        Rp {Number(commissionSummary.totalSales).toLocaleString('id-ID')}
                      </div>
                    </div>
                    <div className="space-y-1">
                      <Label className="text-muted-foreground text-xs">Total Komisi</Label>
                      <div className="rounded-md bg-muted px-3 py-2 text-sm font-semibold">
                        Rp {Number(commissionSummary.totalCommission).toLocaleString('id-ID')}
                      </div>
                    </div>
                    <div className="space-y-1">
                      <Label className="text-muted-foreground text-xs">Sisa Komisi</Label>
                      <div className="rounded-md bg-muted px-3 py-2 text-sm font-semibold">
                        Rp {Number(commissionSummary.remaining).toLocaleString('id-ID')}
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="col-span-3 flex items-center text-sm text-muted-foreground">
                    Komisi dihitung dari rate x total penjualan salesman
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Hapus Salesman</DialogTitle>
            <DialogDescription>
              Yakin ingin menghapus salesman <strong>{selectedRow?.name as string}</strong>? Tindakan ini tidak dapat dibatalkan.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteDialogOpen(false)}>
              Batal
            </Button>
            <Button variant="destructive" onClick={handleDelete} disabled={loading}>
              {loading ? 'Menghapus...' : 'Hapus'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
