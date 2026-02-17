'use client';

import { useState, useEffect, useCallback, useMemo, type ReactNode } from 'react';
import { toast } from 'sonner';
import { useAuthStore } from '@/hooks/use-auth';
import { customersService, Customer, CustomerTransaction } from '@/services/customers.service';
import { useRefreshOnFocus } from '@/components/window-manager/window-context';
import { categoriesService, Category } from '@/services/categories.service';
import { CRUDToolbar, FormMode } from '@/components/shared/crud-toolbar';
import { SpreadsheetGrid, ColDef, RowData } from '@/components/shared/spreadsheet-grid';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { PanelRightOpen, PanelRightClose, Search } from 'lucide-react';
import { SavingOverlay } from '@/components/shared/saving-overlay';

// ── Column definitions ────────────────────────────────────────────────────────
const COLUMNS: ColDef[] = [
  { key: 'code', label: 'Kode', width: 120, frozen: true, type: 'text', required: true },
  { key: 'name', label: 'Nama', width: 200, frozen: true, type: 'text', required: true },
  { key: 'address', label: 'Alamat', width: 200, type: 'text', required: true },
  { key: 'phone', label: 'Telepon', width: 130, type: 'text', required: true },
  { key: 'priceType', label: 'Tipe Harga', width: 100, type: 'select', required: true },
  { key: 'defaultDiscount', label: 'Disc%', width: 80, type: 'number' },
  { key: 'creditLimit', label: 'Limit Kredit', width: 120, type: 'number' },
  { key: 'categoryName', label: 'Kategori', width: 130, type: 'select' },
  { key: 'isBranch', label: 'Cabang', width: 70, type: 'checkbox' },
  { key: 'excludePoints', label: 'No Poin', width: 70, type: 'checkbox' },
  { key: 'outstandingAr', label: 'Piutang', width: 120, type: 'number', readOnly: true },
  { key: 'points', label: 'Poin', width: 80, type: 'number', readOnly: true },
  { key: 'depositBalance', label: 'Deposit', width: 100, type: 'number', readOnly: true },
];

const PRICE_TYPE_OPTIONS = [
  { value: '1', label: 'Harga 1' },
  { value: '2', label: 'Harga 2' },
  { value: '3', label: 'Harga 3' },
  { value: '4', label: 'Harga 4' },
];

function customerToRow(c: Customer): RowData {
  return {
    _id: c.id,
    code: c.code,
    name: c.name,
    address: c.address,
    phone: c.phone,
    priceType: String(c.priceType),
    defaultDiscount: c.defaultDiscount ?? 0,
    creditLimit: c.creditLimit ? Number(c.creditLimit) : 0,
    categoryId: c.categoryId ?? 0,
    categoryName: c.category?.name ?? '',
    isBranch: c.isBranch ?? false,
    excludePoints: c.excludePoints ?? false,
    outstandingAr: Number(c.outstandingAr ?? 0),
    points: Number(c.points ?? 0),
    depositBalance: Number(c.depositBalance ?? 0),
  };
}

export default function CustomersPage() {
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

  // Categories for dropdown
  const [categories, setCategories] = useState<Category[]>([]);

  // Side panel — transaction history
  const [panelOpen, setPanelOpen] = useState(false);
  const [transactions, setTransactions] = useState<CustomerTransaction[]>([]);
  const [txLoading, setTxLoading] = useState(false);

  // Delete dialog
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

  const mode: FormMode = editingRowId
    ? editingRowId === '__new__'
      ? 'add'
      : 'edit'
    : 'view';

  // ── Data loading ──────────────────────────────────────────────────────────
  const loadCustomers = useCallback(
    async (pageNum: number, append = false) => {
      try {
        if (append) setLoadingMore(true);
        else setLoading(true);
        const result = await customersService.getCustomers(
          { page: pageNum, limit: 50, search: searchValue },
          accessToken || undefined,
        );
        const newRows = result.data.map(customerToRow);
        if (append) {
          setRows((prev) => [...prev, ...newRows]);
        } else {
          setRows(newRows);
        }
        setTotal(result.meta.total);
        setHasMore(pageNum < result.meta.totalPages);
        setPage(pageNum);
      } catch (error: any) {
        toast.error('Gagal memuat data pelanggan: ' + error.message);
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [accessToken, searchValue],
  );

  const loadCategories = useCallback(async () => {
    try {
      const result = await categoriesService.getCategories({ page: 1, limit: 100 }, accessToken || undefined);
      setCategories(result.data);
    } catch {
      // silent
    }
  }, [accessToken]);

  useEffect(() => {
    loadCustomers(1);
    loadCategories();
  }, [loadCustomers, loadCategories]);

  useRefreshOnFocus(() => loadCustomers(1));

  const loadMore = useCallback(() => {
    if (!loadingMore && hasMore) {
      loadCustomers(page + 1, true);
    }
  }, [loadCustomers, page, hasMore, loadingMore]);

  // Transaction side-panel
  const loadTransactions = useCallback(
    async (customerId: string) => {
      setTxLoading(true);
      try {
        const result = await customersService.getTransactions(
          customerId,
          { page: 1, limit: 20 },
          accessToken || undefined,
        );
        setTransactions(result.data);
      } catch {
        setTransactions([]);
      } finally {
        setTxLoading(false);
      }
    },
    [accessToken],
  );

  useEffect(() => {
    if (panelOpen && selectedRowId && selectedRowId !== '__new__') {
      loadTransactions(selectedRowId);
    }
  }, [panelOpen, selectedRowId, loadTransactions]);

  // ── CRUD handlers ─────────────────────────────────────────────────────────
  const handleAdd = useCallback(() => {
    const newRow: RowData = {
      _id: '__new__',
      code: '',
      name: '',
      address: '',
      phone: '',
      priceType: '1',
      defaultDiscount: 0,
      creditLimit: 0,
      categoryId: 0,
      categoryName: '',
      isBranch: false,
      excludePoints: false,
      outstandingAr: 0,
      points: 0,
      depositBalance: 0,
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
    const { code, name, address, phone, priceType, defaultDiscount, creditLimit, categoryId, isBranch, excludePoints } = editBuffer;

    if (!code || !name || !address || !phone) {
      toast.error('Kode, Nama, Alamat, dan Telepon wajib diisi');
      return;
    }

    const dto: any = {
      code,
      name,
      address,
      phone,
      priceType: Number(priceType),
      defaultDiscount: Number(defaultDiscount) || 0,
      creditLimit: String(Number(creditLimit) || 0),
      isBranch: !!isBranch,
      excludePoints: !!excludePoints,
    };
    if (Number(categoryId) > 0) dto.categoryId = Number(categoryId);

    try {
      setSaving(true);
      if (editingRowId === '__new__') {
        await customersService.createCustomer(dto, accessToken || undefined);
        toast.success('Pelanggan berhasil ditambahkan');
      } else {
        await customersService.updateCustomer(editingRowId!, dto, accessToken || undefined);
        toast.success('Pelanggan berhasil diubah');
      }
      setEditingRowId(null);
      setEditBuffer(null);
      setSelectedRowId(null);
      loadCustomers(1);
    } catch (error: any) {
      toast.error('Gagal menyimpan pelanggan: ' + error.message);
    } finally {
      setSaving(false);
    }
  }, [editBuffer, editingRowId, accessToken, loadCustomers]);

  const handleDelete = useCallback(async () => {
    if (!selectedRowId || selectedRowId === '__new__') return;
    try {
      setLoading(true);
      await customersService.deleteCustomer(selectedRowId, accessToken || undefined);
      toast.success('Pelanggan berhasil dihapus');
      setSelectedRowId(null);
      setDeleteDialogOpen(false);
      loadCustomers(1);
    } catch (error: any) {
      toast.error('Gagal menghapus pelanggan: ' + error.message);
    } finally {
      setLoading(false);
    }
  }, [selectedRowId, accessToken, loadCustomers]);

  // ── Buffer update ─────────────────────────────────────────────────────────
  const handleUpdateBuffer = useCallback((key: string, value: string | number | boolean) => {
    setEditBuffer((prev) => (prev ? { ...prev, [key]: value } : null));
  }, []);

  // ── Cell override for selects ─────────────────────────────────────────────
  const categoryOptions = useMemo(
    () => categories.map((c) => ({ value: String(c.id), label: c.name })),
    [categories],
  );

  const renderCellOverride = useCallback(
    (row: RowData, col: ColDef, editing: boolean): ReactNode | undefined => {
      // priceType — select (1-4)
      if (col.key === 'priceType') {
        const val = editing ? String(editBuffer?.priceType ?? '1') : String(row.priceType ?? '1');
        if (!editing) {
          const label = PRICE_TYPE_OPTIONS.find((o) => o.value === val)?.label ?? val;
          return <span className="block truncate px-2 text-xs">{label}</span>;
        }
        return (
          <select
            className="h-7 w-full border-0 bg-transparent px-1 pr-5 text-xs outline-none"
            value={val}
            onChange={(e) => handleUpdateBuffer('priceType', e.target.value)}
          >
            {PRICE_TYPE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        );
      }

      // categoryName — select from categories
      if (col.key === 'categoryName') {
        if (!editing) {
          return (
            <span className="block truncate px-2 text-xs">
              {String(row.categoryName || '')}
            </span>
          );
        }
        const catId = String(editBuffer?.categoryId ?? '0');
        return (
          <select
            className="h-7 w-full border-0 bg-transparent px-1 pr-5 text-xs outline-none"
            value={catId}
            onChange={(e) => {
              const id = e.target.value;
              handleUpdateBuffer('categoryId', Number(id));
              const cat = categories.find((c) => String(c.id) === id);
              handleUpdateBuffer('categoryName', cat?.name ?? '');
            }}
          >
            <option value="0">-</option>
            {categoryOptions.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        );
      }

      return undefined;
    },
    [editBuffer, categories, categoryOptions, handleUpdateBuffer],
  );

  // ── Selected customer name for dialogs ────────────────────────────────────
  const selectedName = rows.find((r) => r._id === selectedRowId)?.name ?? '';

  return (
    <div className="relative flex h-full flex-col gap-1.5 p-3">
      {saving && <SavingOverlay message="Menyimpan data pelanggan..." />}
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
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Cari pelanggan..."
                value={searchValue}
                onChange={(e) => setSearchValue(e.target.value)}
                className="h-7 w-48 pl-7 text-xs"
              />
            </div>
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 text-xs"
              onClick={() => setPanelOpen((v) => !v)}
              disabled={!selectedRowId || selectedRowId === '__new__'}
            >
              {panelOpen ? <PanelRightClose className="h-3.5 w-3.5" /> : <PanelRightOpen className="h-3.5 w-3.5" />}
              Transaksi
            </Button>
          </div>
        }
      />

      <div className="flex flex-1 gap-1.5 overflow-hidden">
        {/* Main grid */}
        <div className={`flex flex-col flex-1 overflow-hidden ${panelOpen ? 'max-w-[70%]' : ''}`}>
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
            infoBar={<span>{total} pelanggan</span>}
          />
        </div>

        {/* Transaction side panel */}
        {panelOpen && (
          <div className="w-[30%] flex-shrink-0 overflow-hidden rounded-md border flex flex-col">
            <div className="border-b bg-muted/50 px-3 py-2 text-xs font-semibold text-muted-foreground">
              Riwayat Transaksi
            </div>
            <div className="flex-1 overflow-y-auto">
              {txLoading ? (
                <div className="p-3 text-xs text-muted-foreground">Memuat...</div>
              ) : transactions.length === 0 ? (
                <div className="p-3 text-xs text-muted-foreground">Belum ada transaksi</div>
              ) : (
                <table className="w-full text-xs">
                  <thead className="sticky top-0 bg-muted/30">
                    <tr className="border-b">
                      <th className="px-2 py-1.5 text-left">Faktur</th>
                      <th className="px-2 py-1.5 text-left">Tanggal</th>
                      <th className="px-2 py-1.5 text-right">Total</th>
                      <th className="px-2 py-1.5 text-left">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {transactions.map((tx) => (
                      <tr key={tx.id} className="border-b">
                        <td className="px-2 py-1.5 font-mono">{tx.invoiceNumber}</td>
                        <td className="px-2 py-1.5">{new Date(tx.saleDate).toLocaleDateString('id-ID')}</td>
                        <td className="px-2 py-1.5 text-right">{Number(tx.total).toLocaleString('id-ID')}</td>
                        <td className="px-2 py-1.5">
                          {tx.settlement === 'lunas' ? (
                            <span className="text-green-600">Lunas</span>
                          ) : (
                            <span className="text-orange-600">Belum</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Delete dialog */}
      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Hapus Pelanggan</DialogTitle>
            <DialogDescription>
              Yakin ingin menghapus pelanggan <strong>{selectedName}</strong>? Tindakan ini tidak dapat dibatalkan.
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
