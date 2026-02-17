'use client';

import { useState, useEffect, useCallback, type ReactNode } from 'react';
import { toast } from 'sonner';
import { useAuthStore } from '@/hooks/use-auth';
import { getServerToday } from '@/lib/server-time';
import { promotionsService, Promotion } from '@/services/promotions.service';
import { useRefreshOnFocus } from '@/components/window-manager/window-context';
import { CRUDToolbar, FormMode } from '@/components/shared/crud-toolbar';
import { SpreadsheetGrid, ColDef, RowData } from '@/components/shared/spreadsheet-grid';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useGridHotkeys } from '@/hooks/use-grid-hotkeys';
import { Search } from 'lucide-react';
import { SavingOverlay } from '@/components/shared/saving-overlay';

// ── Column definitions ────────────────────────────────────────────────────────
const COLUMNS: ColDef[] = [
  { key: '_selected', label: '', width: 40, frozen: true, type: 'checkbox' },
  { key: 'promoType', label: 'Tipe', width: 150, frozen: true, type: 'select', required: true },
  { key: 'productCode', label: 'Produk', width: 130, type: 'text', readOnly: true },
  { key: 'discountPct', label: 'Disc%', width: 80, type: 'number' },
  { key: 'fixedPrice', label: 'Harga Tetap', width: 110, type: 'number' },
  { key: 'buyQty', label: 'Beli', width: 70, type: 'number' },
  { key: 'getQty', label: 'Gratis', width: 70, type: 'number' },
  { key: 'startDate', label: 'Mulai', width: 110, type: 'date', required: true },
  { key: 'endDate', label: 'Sampai', width: 110, type: 'date', required: true },
  { key: 'description', label: 'Keterangan', width: 200, type: 'text' },
  { key: 'isActive', label: 'Aktif', width: 60, type: 'checkbox' },
];

const PROMO_TYPE_OPTIONS = [
  { value: 'percentage_discount', label: 'Diskon %' },
  { value: 'fixed_price', label: 'Harga Tetap' },
  { value: 'buy_x_get_y', label: 'Beli X Gratis Y' },
];

function promoToRow(p: Promotion): RowData {
  const productDisplay = p.product ? `${p.product.code} - ${p.product.name}` : p.category ? `[${p.category.name}]` : '';
  return {
    _id: p.id,
    _selected: false,
    promoType: p.promoType,
    productId: p.productId ?? '',
    productCode: productDisplay,
    discountPct: Number(p.discountPct) || 0,
    fixedPrice: Number(p.fixedPrice) || 0,
    buyQty: p.buyQty || 0,
    getQty: p.getQty || 0,
    startDate: p.startDate?.slice(0, 10) ?? '',
    endDate: p.endDate?.slice(0, 10) ?? '',
    description: p.description ?? '',
    isActive: p.isActive,
  };
}

export default function PromotionsPage() {
  const { accessToken } = useAuthStore();

  // Grid state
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

  // Bulk selection
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkDialogOpen, setBulkDialogOpen] = useState(false);
  const [bulkFields, setBulkFields] = useState<Record<string, { enabled: boolean; value: any }>>({
    discountPct: { enabled: false, value: 0 },
    isActive: { enabled: false, value: true },
    startDate: { enabled: false, value: '' },
    endDate: { enabled: false, value: '' },
    description: { enabled: false, value: '' },
  });

  // Delete dialog
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

  // Grid hotkeys
  const [activeField, setActiveField] = useState<string | undefined>(undefined);
  const selectedRowIndex = rows.findIndex((r) => r._id === selectedRowId);

  const handleGridRowUpdate = useCallback((index: number, field: string, value: any) => {
    setRows((prev) => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: value };
      return updated;
    });
  }, []);

  useGridHotkeys({
    data: rows,
    selectedIndex: selectedRowIndex,
    onUpdateRow: handleGridRowUpdate,
    editableFields: ['discountPct', 'description', 'startDate', 'endDate'],
    activeField,
  });

  const mode: FormMode = editingRowId
    ? editingRowId === '__new__'
      ? 'add'
      : 'edit'
    : 'view';

  // ── Data loading ──────────────────────────────────────────────────────────
  const loadPromotions = useCallback(
    async (pageNum: number, append = false) => {
      try {
        if (append) setLoadingMore(true);
        else setLoading(true);
        const result = await promotionsService.getPromotions(
          { page: pageNum, limit: 50, search: searchValue },
          accessToken || undefined,
        );
        const newRows = result.data.map(promoToRow);
        if (append) {
          setRows((prev) => [...prev, ...newRows]);
        } else {
          setRows(newRows);
        }
        setTotal(result.meta.total);
        setHasMore(pageNum < result.meta.totalPages);
        setPage(pageNum);
      } catch (error: any) {
        toast.error('Gagal memuat data promosi: ' + error.message);
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [accessToken, searchValue],
  );

  useEffect(() => {
    loadPromotions(1);
  }, [loadPromotions]);

  useRefreshOnFocus(() => loadPromotions(1));

  const loadMore = useCallback(() => {
    if (!loadingMore && hasMore) {
      loadPromotions(page + 1, true);
    }
  }, [loadPromotions, page, hasMore, loadingMore]);

  // ── CRUD handlers ─────────────────────────────────────────────────────────
  const handleAdd = useCallback(() => {
    const today = getServerToday();
    const newRow: RowData = {
      _id: '__new__',
      _selected: false,
      promoType: 'percentage_discount',
      productId: '',
      productCode: '',
      discountPct: 0,
      fixedPrice: 0,
      buyQty: 0,
      getQty: 0,
      startDate: today,
      endDate: today,
      description: '',
      isActive: true,
    };
    setRows((prev) => [...prev, newRow]);
    setSelectedRowId('__new__');
    setEditingRowId('__new__');
    setEditBuffer({ ...newRow });
  }, []);

  const handleEdit = useCallback(() => {
    if (!selectedRowId || selectedRowId === '__new__') return;
    const row = rows.find((r) => r._id === selectedRowId);
    if (!row) return;
    setEditingRowId(selectedRowId);
    setEditBuffer({ ...row });
  }, [selectedRowId, rows]);

  const handleCancel = useCallback(() => {
    if (editingRowId === '__new__') {
      setRows((prev) => prev.filter((r) => r._id !== '__new__'));
      setSelectedRowId(null);
    }
    setEditingRowId(null);
    setEditBuffer(null);
  }, [editingRowId]);

  const handleSave = useCallback(async () => {
    if (!editBuffer) return;

    const { promoType, startDate, endDate } = editBuffer;
    if (!promoType || !startDate || !endDate) {
      toast.error('Tipe, Tanggal Mulai, dan Tanggal Akhir wajib diisi');
      return;
    }

    const payload: any = {
      promoType,
      productId: editBuffer.productId || undefined,
      startDate: String(startDate),
      endDate: String(endDate),
      description: String(editBuffer.description ?? ''),
      isActive: !!editBuffer.isActive,
    };

    if (promoType === 'percentage_discount') {
      payload.discountPct = Number(editBuffer.discountPct) || 0;
    } else if (promoType === 'fixed_price') {
      payload.fixedPrice = Number(editBuffer.fixedPrice) || 0;
    } else if (promoType === 'buy_x_get_y') {
      payload.buyQty = Number(editBuffer.buyQty) || 0;
      payload.getQty = Number(editBuffer.getQty) || 0;
    }

    try {
      setSaving(true);
      if (editingRowId === '__new__') {
        await promotionsService.createPromotion(payload, accessToken || undefined);
        toast.success('Promosi berhasil ditambahkan');
      } else {
        await promotionsService.updatePromotion(editingRowId!, payload, accessToken || undefined);
        toast.success('Promosi berhasil diubah');
      }
      setEditingRowId(null);
      setEditBuffer(null);
      setSelectedRowId(null);
      loadPromotions(1);
    } catch (error: any) {
      toast.error('Gagal menyimpan promosi: ' + error.message);
    } finally {
      setSaving(false);
    }
  }, [editBuffer, editingRowId, accessToken, loadPromotions]);

  const handleDelete = useCallback(async () => {
    if (!selectedRowId || selectedRowId === '__new__') return;
    try {
      setLoading(true);
      await promotionsService.deletePromotion(selectedRowId, accessToken || undefined);
      toast.success('Promosi berhasil dihapus');
      setSelectedRowId(null);
      setDeleteDialogOpen(false);
      loadPromotions(1);
    } catch (error: any) {
      toast.error('Gagal menghapus promosi: ' + error.message);
    } finally {
      setLoading(false);
    }
  }, [selectedRowId, accessToken, loadPromotions]);

  // ── Bulk update ───────────────────────────────────────────────────────────
  const handleBulkUpdate = useCallback(async () => {
    const updates: Record<string, any> = {};
    for (const [key, field] of Object.entries(bulkFields)) {
      if (field.enabled) updates[key] = field.value;
    }
    if (Object.keys(updates).length === 0) {
      toast.error('Pilih minimal satu field untuk diperbarui');
      return;
    }
    try {
      setLoading(true);
      await promotionsService.bulkUpdatePromotions(
        Array.from(selectedIds),
        updates,
        accessToken || undefined,
      );
      toast.success(`${selectedIds.size} promosi berhasil diperbarui`);
      setBulkDialogOpen(false);
      setSelectedIds(new Set());
      loadPromotions(1);
    } catch (error: any) {
      toast.error('Gagal memperbarui: ' + error.message);
    } finally {
      setLoading(false);
    }
  }, [bulkFields, selectedIds, accessToken, loadPromotions]);

  const toggleBulkField = (field: string, enabled: boolean) => {
    setBulkFields((prev) => ({ ...prev, [field]: { ...prev[field], enabled } }));
  };

  const setBulkFieldValue = (field: string, value: any) => {
    setBulkFields((prev) => ({ ...prev, [field]: { ...prev[field], value } }));
  };

  // ── Buffer update ─────────────────────────────────────────────────────────
  const handleUpdateBuffer = useCallback((key: string, value: string | number | boolean) => {
    setEditBuffer((prev) => (prev ? { ...prev, [key]: value } : null));
  }, []);

  // ── Cell override ─────────────────────────────────────────────────────────
  const renderCellOverride = useCallback(
    (row: RowData, col: ColDef, editing: boolean): ReactNode | undefined => {
      // _selected — bulk checkbox (not part of edit buffer)
      if (col.key === '_selected') {
        const id = row._id as string;
        if (id === '__new__') return <div />;
        return (
          <div className="flex justify-center">
            <Checkbox
              checked={selectedIds.has(id)}
              onCheckedChange={(checked) => {
                const newSet = new Set(selectedIds);
                if (checked) newSet.add(id);
                else newSet.delete(id);
                setSelectedIds(newSet);
              }}
              onClick={(e) => e.stopPropagation()}
            />
          </div>
        );
      }

      // promoType — select
      if (col.key === 'promoType') {
        const val = editing ? String(editBuffer?.promoType ?? '') : String(row.promoType ?? '');
        if (!editing) {
          const label = PROMO_TYPE_OPTIONS.find((o) => o.value === val)?.label ?? val;
          return <Badge variant="outline" className="text-[10px]">{label}</Badge>;
        }
        return (
          <select
            className="h-7 w-full border-0 bg-transparent px-1 pr-5 text-xs outline-none"
            value={val}
            onChange={(e) => handleUpdateBuffer('promoType', e.target.value)}
          >
            {PROMO_TYPE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        );
      }

      // Conditional field visibility based on promoType
      const currentPromoType = editing ? String(editBuffer?.promoType ?? '') : String(row.promoType ?? '');
      if (col.key === 'discountPct' && currentPromoType !== 'percentage_discount') {
        return <span className="block px-2 text-xs text-muted-foreground">-</span>;
      }
      if (col.key === 'fixedPrice' && currentPromoType !== 'fixed_price') {
        return <span className="block px-2 text-xs text-muted-foreground">-</span>;
      }
      if ((col.key === 'buyQty' || col.key === 'getQty') && currentPromoType !== 'buy_x_get_y') {
        return <span className="block px-2 text-xs text-muted-foreground">-</span>;
      }

      return undefined;
    },
    [editBuffer, selectedIds, handleUpdateBuffer],
  );

  return (
    <div className="flex h-full flex-col gap-1.5 p-3">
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
          <div className="relative">
            <Search className="absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Cari promosi..."
              value={searchValue}
              onChange={(e) => setSearchValue(e.target.value)}
              className="h-7 w-48 pl-7 text-xs"
            />
          </div>
        }
      />

      {/* Bulk action bar */}
      {selectedIds.size > 0 && (
        <div className="flex items-center gap-2 rounded-md bg-muted p-2 text-sm">
          <span>{selectedIds.size} promosi dipilih</span>
          <Button size="sm" variant="outline" onClick={() => setBulkDialogOpen(true)}>
            Terapkan ke Terpilih
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setSelectedIds(new Set())}>
            Batal
          </Button>
        </div>
      )}

      <SpreadsheetGrid
        columns={COLUMNS}
        rows={rows}
        selectedRowId={selectedRowId}
        editingRowId={editingRowId}
        editBuffer={editBuffer}
        onSelectRow={setSelectedRowId}
        onStartEdit={(id) => {
          setSelectedRowId(id);
          const row = rows.find((r) => r._id === id);
          if (row) {
            setEditingRowId(id);
            setEditBuffer({ ...row });
          }
        }}
        onUpdateBuffer={handleUpdateBuffer}
        onSaveRow={handleSave}
        onCancelEdit={handleCancel}
        onLoadMore={loadMore}
        loading={loading}
        hasMore={hasMore}
        loadingMore={loadingMore}
        renderCellOverride={renderCellOverride}
        infoBar={<span>{total} promosi</span>}
      />

      {/* Delete dialog */}
      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Hapus Promosi</DialogTitle>
            <DialogDescription>Yakin ingin menghapus promosi ini?</DialogDescription>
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

      {/* Bulk Update Dialog */}
      <Dialog open={bulkDialogOpen} onOpenChange={setBulkDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Update Massal</DialogTitle>
            <DialogDescription>
              Perbarui {selectedIds.size} promosi yang dipilih. Centang field yang ingin diubah.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="flex items-center gap-3">
              <input
                type="checkbox"
                checked={bulkFields.discountPct.enabled}
                onChange={(e) => toggleBulkField('discountPct', e.target.checked)}
                id="bulk-discountPct"
              />
              <Label htmlFor="bulk-discountPct" className="min-w-[120px]">Diskon (%)</Label>
              <Input
                type="number"
                value={bulkFields.discountPct.value}
                onChange={(e) => setBulkFieldValue('discountPct', Number(e.target.value))}
                disabled={!bulkFields.discountPct.enabled}
                className="flex-1"
              />
            </div>
            <div className="flex items-center gap-3">
              <input
                type="checkbox"
                checked={bulkFields.isActive.enabled}
                onChange={(e) => toggleBulkField('isActive', e.target.checked)}
                id="bulk-isActive"
              />
              <Label htmlFor="bulk-isActive" className="min-w-[120px]">Status Aktif</Label>
              <Select
                value={bulkFields.isActive.value ? 'true' : 'false'}
                onValueChange={(val) => setBulkFieldValue('isActive', val === 'true')}
                disabled={!bulkFields.isActive.enabled}
              >
                <SelectTrigger className="flex-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="true">Aktif</SelectItem>
                  <SelectItem value="false">Nonaktif</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-3">
              <input
                type="checkbox"
                checked={bulkFields.startDate.enabled}
                onChange={(e) => toggleBulkField('startDate', e.target.checked)}
                id="bulk-startDate"
              />
              <Label htmlFor="bulk-startDate" className="min-w-[120px]">Tanggal Mulai</Label>
              <Input
                type="date"
                value={bulkFields.startDate.value}
                onChange={(e) => setBulkFieldValue('startDate', e.target.value)}
                disabled={!bulkFields.startDate.enabled}
                className="flex-1"
              />
            </div>
            <div className="flex items-center gap-3">
              <input
                type="checkbox"
                checked={bulkFields.endDate.enabled}
                onChange={(e) => toggleBulkField('endDate', e.target.checked)}
                id="bulk-endDate"
              />
              <Label htmlFor="bulk-endDate" className="min-w-[120px]">Tanggal Akhir</Label>
              <Input
                type="date"
                value={bulkFields.endDate.value}
                onChange={(e) => setBulkFieldValue('endDate', e.target.value)}
                disabled={!bulkFields.endDate.enabled}
                className="flex-1"
              />
            </div>
            <div className="flex items-center gap-3">
              <input
                type="checkbox"
                checked={bulkFields.description.enabled}
                onChange={(e) => toggleBulkField('description', e.target.checked)}
                id="bulk-description"
              />
              <Label htmlFor="bulk-description" className="min-w-[120px]">Keterangan</Label>
              <Input
                value={bulkFields.description.value}
                onChange={(e) => setBulkFieldValue('description', e.target.value)}
                disabled={!bulkFields.description.enabled}
                className="flex-1"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBulkDialogOpen(false)}>
              Batal
            </Button>
            <Button onClick={handleBulkUpdate} disabled={loading}>
              {loading ? 'Memperbarui...' : 'Terapkan'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
