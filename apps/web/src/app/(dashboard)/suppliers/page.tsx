'use client';

import { useState, useEffect, useCallback } from 'react';
import { toast } from 'sonner';
import { useAuthStore } from '@/hooks/use-auth';
import { suppliersService, Supplier } from '@/services/suppliers.service';
import { useRefreshOnFocus } from '@/components/window-manager/window-context';
import { CRUDToolbar, FormMode } from '@/components/shared/crud-toolbar';
import { SpreadsheetGrid, ColDef, RowData } from '@/components/shared/spreadsheet-grid';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { History, X } from 'lucide-react';
import { SavingOverlay } from '@/components/shared/saving-overlay';

const PAGE_SIZE = 50;

const columns: ColDef[] = [
  { key: 'code', label: 'Kode', width: 120, frozen: true, type: 'text', required: true },
  { key: 'name', label: 'Nama', width: 200, frozen: true, type: 'text', required: true },
  { key: 'address', label: 'Alamat', width: 250, type: 'text', required: true },
  { key: 'phone', label: 'Telepon', width: 130, type: 'text', required: true },
  { key: 'contactPerson', label: 'Kontak', width: 150, type: 'text' },
  { key: 'outstandingAp', label: 'Hutang', width: 120, type: 'number', readOnly: true },
];

function supplierToRow(s: Supplier): RowData {
  return {
    _id: s.id,
    code: s.code,
    name: s.name,
    address: s.address || '',
    phone: s.phone || '',
    contactPerson: s.contactPerson || '',
    outstandingAp: Number(s.outstandingAp || 0),
  };
}

function emptyRow(): RowData {
  return { _id: '__new__', code: '', name: '', address: '', phone: '', contactPerson: '', outstandingAp: 0 };
}

export default function SuppliersPage() {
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
  const [historyOpen, setHistoryOpen] = useState(false);
  const [purchaseHistory, setPurchaseHistory] = useState<any[]>([]);

  const mode: FormMode = editingRowId ? (editingRowId === '__new__' ? 'add' : 'edit') : 'view';

  const loadSuppliers = useCallback(async (pageNum: number, append: boolean) => {
    try {
      if (append) setLoadingMore(true); else setLoading(true);
      const result = await suppliersService.getSuppliers(
        { page: pageNum, limit: PAGE_SIZE, search: searchValue },
        accessToken || undefined,
      );
      const newRows = result.data.map(supplierToRow);
      setRows((prev) => append ? [...prev, ...newRows] : newRows);
      setTotal(result.meta.total);
      setHasMore(pageNum < result.meta.totalPages);
      setPage(pageNum);
    } catch (error: any) {
      toast.error('Gagal memuat data supplier: ' + error.message);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [accessToken, searchValue]);

  useEffect(() => {
    loadSuppliers(1, false);
  }, [searchValue]);

  useRefreshOnFocus(() => loadSuppliers(1, false));

  const loadMore = useCallback(() => {
    if (!loadingMore && hasMore) loadSuppliers(page + 1, true);
  }, [loadingMore, hasMore, page, loadSuppliers]);

  const loadPurchaseHistory = async (supplierId: string) => {
    try {
      const result = await suppliersService.getPurchaseHistory(supplierId, { page: 1, limit: 20 }, accessToken || undefined);
      setPurchaseHistory(result.data || []);
    } catch {
      setPurchaseHistory([]);
    }
  };

  // ── CRUD handlers ──
  const handleAdd = () => {
    const newRow = emptyRow();
    setRows((prev) => [...prev, newRow]);
    setSelectedRowId('__new__');
    setEditingRowId('__new__');
    setEditBuffer({ ...newRow });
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
    // Validate required fields
    for (const col of columns) {
      if (col.required && !col.readOnly && !editBuffer[col.key]) {
        toast.error(`${col.label} wajib diisi`);
        return;
      }
    }
    try {
      setSaving(true);
      const dto = {
        code: String(editBuffer.code),
        name: String(editBuffer.name),
        address: String(editBuffer.address),
        phone: String(editBuffer.phone),
        contactPerson: String(editBuffer.contactPerson || ''),
      };
      if (editingRowId === '__new__') {
        await suppliersService.createSupplier(dto, accessToken || undefined);
        toast.success('Supplier berhasil ditambahkan');
      } else {
        await suppliersService.updateSupplier(editingRowId!, dto, accessToken || undefined);
        toast.success('Supplier berhasil diubah');
      }
      setEditingRowId(null);
      setEditBuffer(null);
      setSelectedRowId(null);
      loadSuppliers(1, false);
    } catch (error: any) {
      toast.error('Gagal menyimpan supplier: ' + error.message);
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
    try {
      setLoading(true);
      await suppliersService.deleteSupplier(selectedRowId, accessToken || undefined);
      toast.success('Supplier berhasil dihapus');
      setSelectedRowId(null);
      setDeleteDialogOpen(false);
      loadSuppliers(1, false);
    } catch (error: any) {
      toast.error('Gagal menghapus supplier: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSelectRow = (id: string) => {
    setSelectedRowId(id);
    if (historyOpen) loadPurchaseHistory(id);
  };

  const toggleHistory = () => {
    if (!historyOpen && selectedRowId && selectedRowId !== '__new__') {
      loadPurchaseHistory(selectedRowId);
    }
    setHistoryOpen((v) => !v);
  };

  return (
    <div className="relative flex h-full flex-col gap-1.5 p-3">
      {saving && <SavingOverlay message="Menyimpan data supplier..." />}
      <CRUDToolbar
        mode={mode}
        onAdd={handleAdd}
        onEdit={handleEdit}
        onSave={handleSave}
        onDelete={() => setDeleteDialogOpen(true)}
        onCancel={handleCancel}
        loading={loading}
        canEdit={!!selectedRowId && selectedRowId !== '__new__'}
        canDelete={!!selectedRowId && selectedRowId !== '__new__'}
        extraButtons={
          <>
            <Input
              placeholder="Cari kode, nama, atau telepon..."
              value={searchValue}
              onChange={(e) => setSearchValue(e.target.value)}
              className="h-7 w-56 text-xs"
              disabled={!!editingRowId}
            />
            <Button
              variant={historyOpen ? 'secondary' : 'outline'}
              size="sm"
              className="gap-1.5 text-xs"
              onClick={toggleHistory}
              disabled={!!editingRowId}
            >
              <History className="h-3.5 w-3.5" />
              Riwayat
            </Button>
          </>
        }
      />

      <div className="flex flex-1 gap-3 overflow-hidden">
        <div className="flex-1 flex flex-col overflow-hidden">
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
            infoBar={<span>{total} supplier</span>}
          />
        </div>

        {/* Purchase history side panel */}
        {historyOpen && (
          <div className="w-80 flex-shrink-0 rounded-md border bg-background p-3 overflow-y-auto">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-semibold">Riwayat Pembelian</h3>
              <Button variant="ghost" size="sm" onClick={() => setHistoryOpen(false)}>
                <X className="h-3.5 w-3.5" />
              </Button>
            </div>
            {!selectedRowId || selectedRowId === '__new__' ? (
              <p className="text-xs text-muted-foreground">Pilih supplier untuk melihat riwayat</p>
            ) : purchaseHistory.length === 0 ? (
              <p className="text-xs text-muted-foreground">Belum ada riwayat pembelian</p>
            ) : (
              <div className="space-y-2">
                {purchaseHistory.map((p: any, idx: number) => (
                  <div key={idx} className="rounded-md border p-2 text-xs space-y-1">
                    <div className="flex justify-between">
                      <span className="font-mono">{p.invoiceNumber || '-'}</span>
                      <span>{p.purchaseDate ? new Date(p.purchaseDate).toLocaleDateString('id-ID') : '-'}</span>
                    </div>
                    <div className="flex justify-between text-muted-foreground">
                      <span>{p.purchaseType || '-'}</span>
                      <span>Rp {Number(p.total || 0).toLocaleString('id-ID')}</span>
                    </div>
                    <div className="text-right">
                      <span className={p.settlement === 'lunas' ? 'text-green-600' : 'text-yellow-600'}>
                        {p.settlement === 'lunas' ? 'Lunas' : 'Belum Lunas'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Hapus Supplier</DialogTitle>
            <DialogDescription>
              Yakin ingin menghapus supplier <strong>{rows.find((r) => r._id === selectedRowId)?.name as string}</strong>? Tindakan ini tidak dapat dibatalkan.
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
