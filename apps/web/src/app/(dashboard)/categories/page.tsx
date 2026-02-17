'use client';

import { useState, useEffect, useCallback, type ReactNode } from 'react';
import { toast } from 'sonner';
import { useAuthStore } from '@/hooks/use-auth';
import { categoriesService, Category } from '@/services/categories.service';
import { useRefreshOnFocus } from '@/components/window-manager/window-context';
import { CRUDToolbar, FormMode } from '@/components/shared/crud-toolbar';
import { SpreadsheetGrid, ColDef, RowData } from '@/components/shared/spreadsheet-grid';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { SavingOverlay } from '@/components/shared/saving-overlay';

const columns: ColDef[] = [
  { key: 'code', label: 'Kode', width: 130, frozen: true, type: 'text', required: true },
  { key: 'name', label: 'Nama', width: 200, frozen: true, type: 'text', required: true },
  { key: 'description', label: 'Keterangan', width: 250, type: 'text' },
  { key: 'parentName', label: 'Induk', width: 150, type: 'select' },
  { key: 'productCount', label: 'Jml Produk', width: 90, type: 'number', readOnly: true },
  { key: 'customerCount', label: 'Jml Pelanggan', width: 100, type: 'number', readOnly: true },
];

function categoryToRow(c: Category, depth: number): RowData {
  return {
    _id: String(c.id),
    code: c.code || '',
    name: c.name,
    description: c.description || '',
    parentId: c.parentId ?? '',
    parentName: c.parent?.name || '',
    productCount: c._count?.products || 0,
    customerCount: c._count?.customers || 0,
    _depth: depth,
  };
}

function emptyRow(): RowData {
  return { _id: '__new__', code: '', name: '', description: '', parentId: '', parentName: '', productCount: 0, customerCount: 0, _depth: 0 };
}

// Build a tree-ordered flat list with depth information
function flattenWithDepth(categories: Category[]): { cat: Category; depth: number }[] {
  const byParent = new Map<number | null, Category[]>();
  for (const c of categories) {
    const key = c.parentId ?? null;
    if (!byParent.has(key)) byParent.set(key, []);
    byParent.get(key)!.push(c);
  }

  const result: { cat: Category; depth: number }[] = [];
  function walk(parentId: number | null, depth: number) {
    const children = byParent.get(parentId) || [];
    for (const child of children) {
      result.push({ cat: child, depth });
      walk(child.id, depth + 1);
    }
  }
  walk(null, 0);

  // If tree walk missed any (e.g. orphans), append them at depth 0
  const seen = new Set(result.map((r) => r.cat.id));
  for (const c of categories) {
    if (!seen.has(c.id)) result.push({ cat: c, depth: 0 });
  }

  return result;
}

export default function CategoriesPage() {
  const { accessToken } = useAuthStore();
  const [allCategories, setAllCategories] = useState<Category[]>([]);
  const [rows, setRows] = useState<RowData[]>([]);
  const [selectedRowId, setSelectedRowId] = useState<string | null>(null);
  const [editingRowId, setEditingRowId] = useState<string | null>(null);
  const [editBuffer, setEditBuffer] = useState<RowData | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [searchValue, setSearchValue] = useState('');
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

  const mode: FormMode = editingRowId ? (editingRowId === '__new__' ? 'add' : 'edit') : 'view';

  const loadCategories = useCallback(async () => {
    try {
      setLoading(true);
      const result = await categoriesService.getCategories(
        { search: searchValue },
        accessToken || undefined,
      );
      setAllCategories(result.data);
      const ordered = flattenWithDepth(result.data);
      setRows(ordered.map(({ cat, depth }) => categoryToRow(cat, depth)));
    } catch (error: any) {
      toast.error('Gagal memuat data kelompok barang: ' + error.message);
    } finally {
      setLoading(false);
    }
  }, [accessToken, searchValue]);

  useEffect(() => {
    loadCategories();
  }, [searchValue]);

  useRefreshOnFocus(loadCategories);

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
    for (const col of columns) {
      if (col.required && !col.readOnly && !editBuffer[col.key]) {
        toast.error(`${col.label} wajib diisi`);
        return;
      }
    }
    try {
      setSaving(true);
      const parentIdVal = editBuffer.parentId ? Number(editBuffer.parentId) : null;
      const dto = {
        code: String(editBuffer.code),
        name: String(editBuffer.name),
        description: String(editBuffer.description || ''),
        parentId: parentIdVal,
      };
      if (editingRowId === '__new__') {
        await categoriesService.createCategory(dto, accessToken || undefined);
        toast.success('Kelompok barang berhasil ditambahkan');
      } else {
        await categoriesService.updateCategory(Number(editingRowId), dto, accessToken || undefined);
        toast.success('Kelompok barang berhasil diubah');
      }
      setEditingRowId(null);
      setEditBuffer(null);
      setSelectedRowId(null);
      loadCategories();
    } catch (error: any) {
      toast.error('Gagal menyimpan kelompok barang: ' + error.message);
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
      await categoriesService.deleteCategory(Number(selectedRowId), accessToken || undefined);
      toast.success('Kelompok barang berhasil dihapus');
      setSelectedRowId(null);
      setDeleteDialogOpen(false);
      loadCategories();
    } catch (error: any) {
      toast.error('Gagal menghapus kelompok barang: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  // Custom cell rendering for hierarchy indentation + parent select dropdown
  const renderCellOverride = (row: RowData, col: ColDef, editing: boolean): ReactNode | undefined => {
    // Name column: show hierarchy indent in display mode
    if (col.key === 'name' && !editing) {
      const depth = Number(row._depth || 0);
      return (
        <span className="block truncate px-2 text-xs" style={{ paddingLeft: depth * 16 + 8 }}>
          {depth > 0 ? '\u2514 ' : ''}{String(row.name)}
        </span>
      );
    }

    // Parent select: render dropdown when editing
    if (col.key === 'parentName' && editing) {
      const currentId = editingRowId !== '__new__' ? Number(editingRowId) : -1;
      const options = allCategories.filter((c) => c.id !== currentId);
      return (
        <select
          className="h-7 w-full border-0 bg-transparent px-1 pr-5 text-xs outline-none"
          value={String(editBuffer?.parentId || '')}
          onChange={(e) => {
            const val = e.target.value;
            const cat = options.find((c) => c.id === Number(val));
            setEditBuffer((prev) => prev ? { ...prev, parentId: val || '', parentName: cat?.name || '' } : null);
          }}
        >
          <option value="">Tanpa induk</option>
          {options.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
      );
    }

    // Parent name: show text in display mode
    if (col.key === 'parentName' && !editing) {
      return (
        <span className="block truncate px-2 text-xs">
          {String(row.parentName || '-')}
        </span>
      );
    }

    return undefined;
  };

  const selectedRow = rows.find((r) => r._id === selectedRowId);

  return (
    <div className="relative flex h-full flex-col gap-1.5 p-3">
      {saving && <SavingOverlay message="Menyimpan data kelompok..." />}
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
          <Input
            placeholder="Cari nama kelompok barang..."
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
          onSelectRow={setSelectedRowId}
          onStartEdit={(id) => {
              setSelectedRowId(id);
              const row = rows.find((r) => r._id === id);
              if (row) { setEditingRowId(id); setEditBuffer({ ...row }); }
            }}
          onUpdateBuffer={(key, value) => setEditBuffer((prev) => prev ? { ...prev, [key]: value } : null)}
          onSaveRow={handleSave}
          onCancelEdit={handleCancel}
          loading={loading}
          hasMore={false}
          renderCellOverride={renderCellOverride}
          infoBar={<span>{rows.filter((r) => r._id !== '__new__').length} kelompok barang</span>}
        />
      </div>

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Hapus Kelompok Barang</DialogTitle>
            <DialogDescription>
              Yakin ingin menghapus kelompok <strong>{selectedRow?.name as string}</strong>?
              {selectedRow && Number(selectedRow.productCount || 0) > 0 && (
                <span className="block mt-2 text-yellow-600">
                  <strong>Perhatian:</strong> Kelompok ini memiliki {selectedRow.productCount} barang terkait.
                </span>
              )}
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
