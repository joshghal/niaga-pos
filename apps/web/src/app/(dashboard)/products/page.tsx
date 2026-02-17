'use client';

import { useState, useEffect, useCallback, useMemo, type ReactNode } from 'react';
import { toast } from 'sonner';
import { PlusCircle, Check, ChevronsUpDown, Plus, Trash2, X, FolderTree, FileSpreadsheet, Search, Package, Camera } from 'lucide-react';
import { CameraScanner } from '@/components/shared/camera-scanner';
import { useAuthStore } from '@/hooks/use-auth';
import { useWindowStore } from '@/hooks/use-window-store';
import { usePrintServer } from '@/hooks/use-print-server';
import { getServerToday } from '@/lib/server-time';
import { productsService, Product } from '@/services/products.service';
import { categoriesService, Category } from '@/services/categories.service';
import { suppliersService, Supplier } from '@/services/suppliers.service';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import { SpreadsheetGrid, type ColDef, type RowData } from '@/components/shared/spreadsheet-grid';
import { CRUDToolbar, ToolbarButton, type FormMode } from '@/components/shared/crud-toolbar';
import { getHotkeyMap } from '@/lib/hotkey-config';
import { useWindowActive, useRefreshOnFocus } from '@/components/window-manager/window-context';
import { SavingOverlay } from '@/components/shared/saving-overlay';

const BASE_COLUMNS: ColDef[] = [
  { key: 'code', label: 'Kode Barang', width: 130, frozen: true, readOnly: true, sortable: true },
  { key: 'name', label: 'Nama Barang', width: 220, frozen: true, required: true, sortable: true },
  { key: 'categoryName', label: 'Kelompok', width: 130, frozen: true, required: true },
  { key: 'unit', label: 'Satuan', width: 80, frozen: true, required: true },
  { key: 'margin', label: 'Margin%', width: 80, type: 'number' },
  { key: 'defaultDiscount', label: 'Disc%', width: 80, type: 'number' },
  { key: 'packQuantity', label: 'Isi Kemasan', width: 100, type: 'number' },
  { key: 'parentProductCode', label: 'Kode Kemasan', width: 120 },
  { key: 'stockActual', label: 'Stok Aktual', width: 100, type: 'number', readOnly: true },
  { key: 'costPrice', label: 'Harga Modal', width: 110, type: 'number', readOnly: true },
  { key: 'purchasePrice', label: 'Harga Beli', width: 110, type: 'number' },
  { key: 'sellPrice1', label: 'Harga Jual Umum', width: 130, type: 'number' },
  { key: 'sellPrice2', label: 'Harga Jual 1', width: 110, type: 'number' },
  { key: 'sellPrice3', label: 'Harga Jual 2', width: 110, type: 'number' },
  { key: 'sellPrice4', label: 'Harga Jual 3', width: 110, type: 'number' },
  { key: 'minQty1', label: 'Jumlah 1', width: 90, type: 'number' },
  { key: 'minQty2', label: 'Jumlah 2', width: 90, type: 'number' },
  { key: 'minQty3', label: 'Jumlah 3', width: 90, type: 'number' },
  { key: 'isService', label: 'Jasa', width: 60, type: 'checkbox' },
  { key: 'minStock', label: 'Stok Min', width: 90, type: 'number' },
  { key: 'maxStock', label: 'Stok Maks', width: 90, type: 'number' },
  { key: 'minSellQty', label: 'Jual Min', width: 90, type: 'number' },
  { key: 'supplierCode', label: 'Kode Suplier', width: 120 },
  { key: 'commission', label: 'Nilai Komisi', width: 100, type: 'number' },
];

function productToRow(p: Product): RowData {
  const prices = p.prices || [];
  const p1 = prices.find((pr) => pr.priceLevel === 1);
  const p2 = prices.find((pr) => pr.priceLevel === 2);
  const p3 = prices.find((pr) => pr.priceLevel === 3);
  const p4 = prices.find((pr) => pr.priceLevel === 4);
  return {
    _id: p.id,
    code: p.code,
    name: p.name,
    unit: p.unit,
    categoryName: p.category?.name || '',
    categoryId: p.categoryId ?? '',
    margin: p.margin || '0',
    defaultDiscount: p.defaultDiscount || '0',
    packQuantity: p.packQuantity ?? 1,
    parentProductCode: p.parentProductCode || '',
    stockActual: p.stockActual,
    costPrice: p.costPrice,
    purchasePrice: p.purchasePrice || '0',
    sellPrice1: p1?.sellPrice || p.sellPrice1 || '',
    sellPrice2: p2?.sellPrice || p.sellPrice2 || '',
    sellPrice3: p3?.sellPrice || p.sellPrice3 || '',
    sellPrice4: p4?.sellPrice || p.sellPrice4 || '',
    minQty1: p2?.minQuantity ?? '',
    minQty2: p3?.minQuantity ?? '',
    minQty3: p4?.minQuantity ?? '',
    isService: p.isService ?? false,
    minStock: p.minStock || '0',
    maxStock: p.maxStock || '0',
    minSellQty: p.minSellQty || '0',
    supplierCode: p.defaultSupplier?.code || '',
    supplierId: p.defaultSupplierId || '',
    commission: p.commission || '0',
  };
}

function emptyRow(): RowData {
  return {
    _id: '__new__',
    code: '', name: '', unit: '', categoryName: '', categoryId: '',
    margin: '0', defaultDiscount: '0', packQuantity: '1', parentProductCode: '',
    stockActual: 0, costPrice: '0', purchasePrice: '0',
    sellPrice1: '0', sellPrice2: '', sellPrice3: '', sellPrice4: '',
    minQty1: '', minQty2: '', minQty3: '',
    isService: false, minStock: '0', maxStock: '0', minSellQty: '0',
    supplierCode: '', supplierId: '', commission: '0',
  };
}

// ── Main Component ──────────────────────────────────────────────────────────
export default function ProductsPage() {
  const { accessToken } = useAuthStore();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [rows, setRows] = useState<RowData[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const PAGE_SIZE = 50;
  const [searchValue, setSearchValue] = useState('');
  const [categories, setCategories] = useState<Category[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [unitSuggestions, setUnitSuggestions] = useState<string[]>([]);
  const [selectedRowId, setSelectedRowId] = useState<string | null>(null);
  const [editingRowId, setEditingRowId] = useState<string | null>(null);
  const [editBuffer, setEditBuffer] = useState<RowData | null>(null);

  // Sorting (default: last added first)
  const [sortBy, setSortBy] = useState<string | undefined>(undefined);
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc' | undefined>(undefined);

  // Category filter
  const [filterCategoryId, setFilterCategoryId] = useState<number | undefined>(undefined);
  const [categoryFilterOpen, setCategoryFilterOpen] = useState(false);

  // Delete dialog
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [catComboOpen, setCatComboOpen] = useState(false);

  // Product lookup (F1 on Kode Kemasan)
  const [productLookupOpen, setProductLookupOpen] = useState(false);
  const [lookupResults, setLookupResults] = useState<Product[]>([]);
  const [lookupSearch, setLookupSearch] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);

  // VB6 toolbar options
  const [autoCode, setAutoCode] = useState(true);
  const [showInactive, setShowInactive] = useState(false);
  const [capitalize, setCapitalize] = useState(false);
  const [searchField, setSearchField] = useState<string>('all');

  // Dynamic columns: code is editable when autoCode is off
  const COLUMNS = BASE_COLUMNS.map((c) =>
    c.key === 'code' && !autoCode ? { ...c, readOnly: false, required: true } : c,
  );

  // Alias side panel
  const [aliasPanelOpen, setAliasPanelOpen] = useState(false);
  const [aliases, setAliases] = useState<{ id: number; aliasCode: string }[]>([]);
  const [newAlias, setNewAlias] = useState('');
  const [aliasCameraOpen, setAliasCameraOpen] = useState(false);
  const [aliasLoading, setAliasLoading] = useState(false);

  // ── Data loading ────────────────────────────────────────────────────────
  // Reset and reload when search/filter changes
  useEffect(() => { resetAndLoad(); }, [searchValue, filterCategoryId, sortBy, sortOrder]);
  useEffect(() => { loadCategories(); loadSuppliers(); loadUnits(); }, []);

  const resetAndLoad = () => {
    setRows([]);
    setPage(1);
    setHasMore(true);
    loadProducts(1, true);
  };

  useRefreshOnFocus(resetAndLoad);

  const loadProducts = async (pageNum = page, reset = false) => {
    if (reset) setLoading(true); else setLoadingMore(true);
    try {
      const result = await productsService.getProducts(
        { page: pageNum, limit: PAGE_SIZE, search: searchValue, categoryId: filterCategoryId, sortBy, sortOrder },
        accessToken || undefined,
      );
      const newRows = result.data.map(productToRow);
      setRows((prev) => reset ? newRows : [...prev, ...newRows]);
      setTotal(result.meta.total);
      setHasMore(pageNum < result.meta.totalPages);
      setPage(pageNum);
    } catch (error: any) {
      toast.error('Gagal memuat data produk: ' + error.message);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  };

  const handleSort = (key: string) => {
    if (sortBy === key) {
      // Toggle: asc → desc → clear (back to default)
      if (sortOrder === 'asc') {
        setSortOrder('desc');
      } else {
        setSortBy(undefined);
        setSortOrder(undefined);
      }
    } else {
      setSortBy(key);
      setSortOrder('asc');
    }
  };

  const loadMore = useCallback(() => {
    if (loadingMore || !hasMore) return;
    loadProducts(page + 1);
  }, [loadingMore, hasMore, page, searchValue, filterCategoryId, sortBy, sortOrder]);

  const loadCategories = async () => {
    try {
      const result = await categoriesService.getCategories({ page: 1, limit: 200 }, accessToken || undefined);
      setCategories(result.data);
    } catch (_) {}
  };

  const loadSuppliers = async () => {
    try {
      const result = await suppliersService.getSuppliers({ page: 1, limit: 200 }, accessToken || undefined);
      setSuppliers(result.data);
    } catch (_) {}
  };

  const loadUnits = async () => {
    try {
      const units = await productsService.getUnits(accessToken || undefined);
      setUnitSuggestions(units);
    } catch (_) {}
  };

  // ── Product lookup for Kode Kemasan (F1) ────────────────────────────────
  const searchLookupProducts = async (search: string) => {
    setLookupSearch(search);
    if (!search.trim()) { setLookupResults([]); setLookupLoading(false); return; }
    setLookupLoading(true);
    try {
      const result = await productsService.getProducts(
        { page: 1, limit: 20, search },
        accessToken || undefined,
      );
      const currentCode = String(editBuffer?.code || '');
      setLookupResults(result.data.filter((p) => p.code !== currentCode));
    } catch { setLookupResults([]); }
    finally { setLookupLoading(false); }
  };

  const openProductLookup = () => {
    // Pre-fill with previous row's code (VB6 packaging workflow: smallest unit first, then bigger units linking back)
    const editIdx = rows.findIndex((r) => r._id === editingRowId);
    const prevCode = editIdx > 0 ? String(rows[editIdx - 1].code || '') : '';
    setProductLookupOpen(true);
    if (prevCode) {
      searchLookupProducts(prevCode);
    }
  };

  const handleSelectLookupProduct = (product: Product) => {
    setEditBuffer((prev) => prev ? { ...prev, parentProductCode: product.code } : prev);
    setProductLookupOpen(false);
    setLookupSearch('');
    setLookupResults([]);
  };

  // ── Alias side panel ───────────────────────────────────────────────────
  const loadAliases = useCallback(async (productId: string) => {
    if (!productId || productId === '__new__') { setAliases([]); return; }
    try {
      const product = await productsService.getProduct(productId, accessToken || undefined);
      setAliases((product as any).aliases || []);
    } catch { setAliases([]); }
  }, [accessToken]);

  // Auto-load aliases when selected row changes while panel is open
  useEffect(() => {
    if (aliasPanelOpen && selectedRowId) {
      setNewAlias('');
      loadAliases(selectedRowId);
    }
  }, [aliasPanelOpen, selectedRowId, loadAliases]);

  const toggleAliasPanel = () => {
    const next = !aliasPanelOpen;
    setAliasPanelOpen(next);
    if (next && selectedRowId) loadAliases(selectedRowId);
  };

  const addAlias = async () => {
    if (!selectedRowId || !newAlias.trim()) return;
    try {
      setAliasLoading(true);
      await productsService.addAlias(selectedRowId, newAlias.trim(), accessToken || undefined);
      setNewAlias('');
      await loadAliases(selectedRowId);
      toast.success('Alias berhasil ditambahkan');
    } catch (error: any) {
      toast.error(error.message || 'Gagal menambah alias');
    } finally { setAliasLoading(false); }
  };

  const removeAlias = async (aliasId: number) => {
    if (!selectedRowId) return;
    try {
      setAliasLoading(true);
      await productsService.deleteAlias(selectedRowId, aliasId, accessToken || undefined);
      setAliases((prev) => prev.filter((a) => a.id !== aliasId));
      toast.success('Alias berhasil dihapus');
    } catch (error: any) {
      toast.error(error.message || 'Gagal menghapus alias');
    } finally { setAliasLoading(false); }
  };

  // ── Editing ─────────────────────────────────────────────────────────────
  const startEdit = (rowId: string) => {
    const row = rows.find((r) => r._id === rowId);
    if (!row) return;
    setEditingRowId(rowId);
    setEditBuffer({ ...row });
  };

  const startAdd = () => {
    const newRow = emptyRow();
    setRows([...rows, newRow]);
    setEditingRowId('__new__');
    setEditBuffer({ ...newRow });
    setSelectedRowId('__new__');
  };

  const cancelEdit = () => {
    if (editingRowId === '__new__') {
      setRows(rows.filter((r) => r._id !== '__new__'));
      setSelectedRowId(null);
    }
    setEditingRowId(null);
    setEditBuffer(null);
  };

  const updateBuffer = (key: string, value: string | number | boolean) => {
    // Apply capitalize for text fields
    const finalValue = capitalize && typeof value === 'string' && (key === 'name' || key === 'unit')
      ? value.toUpperCase()
      : value;
    setEditBuffer((prev) => prev ? { ...prev, [key]: finalValue } : prev);
  };

  const saveRow = async () => {
    if (!editBuffer) return;

    // Validate mandatory fields
    const missing: string[] = [];
    if (!String(editBuffer.name).trim()) missing.push('Nama Barang');
    if (!String(editBuffer.unit).trim()) missing.push('Satuan');
    if (!editBuffer.categoryId) missing.push('Kelompok');
    if (missing.length > 0) {
      toast.error(`Kolom wajib belum diisi: ${missing.join(', ')}`);
      return;
    }

    // Validate satuan bertingkat — mutual fill + self-reference
    const parentCode = String(editBuffer.parentProductCode || '').trim();
    const packQty = Number(editBuffer.packQuantity) || 1;
    if (parentCode && packQty <= 1) {
      toast.error('Isi Kemasan harus > 1 jika Kode Kemasan diisi');
      return;
    }
    if (packQty > 1 && !parentCode) {
      toast.error('Kode Kemasan wajib diisi jika Isi Kemasan > 1');
      return;
    }
    if (parentCode && parentCode === String(editBuffer.code || '').trim()) {
      toast.error('Kode Kemasan tidak boleh sama dengan Kode Barang sendiri');
      return;
    }

    try {
      setSaving(true);

      // Resolve supplier ID from code
      let supplierId = editBuffer.supplierId as string;
      if (editBuffer.supplierCode && !supplierId) {
        const sup = suppliers.find((s) => s.code === editBuffer.supplierCode);
        if (sup) supplierId = sup.id;
      }

      // Resolve category ID from name
      let catId = editBuffer.categoryId as number | string;
      if (editBuffer.categoryName && !catId) {
        const cat = categories.find((c) => c.name === editBuffer.categoryName);
        if (cat) catId = cat.id;
      }

      // Build prices array from sellPrice1-4 fields
      const prices: { priceLevel: number; sellPrice: number; minQuantity: number }[] = [];
      if (Number(editBuffer.sellPrice1)) prices.push({ priceLevel: 1, sellPrice: Number(editBuffer.sellPrice1), minQuantity: 0 });
      if (Number(editBuffer.sellPrice2)) prices.push({ priceLevel: 2, sellPrice: Number(editBuffer.sellPrice2), minQuantity: Number(editBuffer.minQty1) || 0 });
      if (Number(editBuffer.sellPrice3)) prices.push({ priceLevel: 3, sellPrice: Number(editBuffer.sellPrice3), minQuantity: Number(editBuffer.minQty2) || 0 });
      if (Number(editBuffer.sellPrice4)) prices.push({ priceLevel: 4, sellPrice: Number(editBuffer.sellPrice4), minQuantity: Number(editBuffer.minQty3) || 0 });

      const payload: any = {
        name: String(editBuffer.name).trim(),
        unit: String(editBuffer.unit).trim(),
        purchasePrice: Number(editBuffer.purchasePrice) || 0,
        margin: Number(editBuffer.margin) || 0,
        defaultDiscount: Number(editBuffer.defaultDiscount) || 0,
        packQuantity: Number(editBuffer.packQuantity) || 1,
        parentProductCode: String(editBuffer.parentProductCode || '').trim() || undefined,
        isService: !!editBuffer.isService,
        minStock: Number(editBuffer.minStock) || 0,
        maxStock: Number(editBuffer.maxStock) || 0,
        minSellQty: Number(editBuffer.minSellQty) || 0,
        commission: Number(editBuffer.commission) || 0,
        categoryId: catId ? Number(catId) : undefined,
        defaultSupplierId: supplierId || undefined,
        prices,
      };

      if (editingRowId === '__new__') {
        await productsService.createProduct(payload, accessToken || undefined);
        toast.success('Produk berhasil ditambahkan');
      } else {
        await productsService.updateProduct(editingRowId!, payload, accessToken || undefined);
        toast.success('Produk berhasil diubah');

        // Sync name to all linked products in packaging chain
        const editIdx = rows.findIndex((r) => r._id === editingRowId);
        const oldName = editIdx >= 0 ? String(rows[editIdx].name || '') : '';
        const newName = payload.name;
        if (oldName && newName !== oldName && editIdx >= 0) {
          const chainIds = getPackagingChain(editIdx).filter((id) => id !== editingRowId && id !== '__new__');
          for (const id of chainIds) {
            try {
              await productsService.updateProduct(id, { name: newName } as any, accessToken || undefined);
            } catch { /* silent — best effort sync */ }
          }
          if (chainIds.length > 0) toast.info(`Nama diperbarui ke ${chainIds.length} produk terkait`);
        }
      }

      setEditingRowId(null);
      setEditBuffer(null);
      resetAndLoad();
      loadUnits(); // refresh unit suggestions after save
    } catch (error: any) {
      toast.error('Gagal menyimpan: ' + error.message);
    } finally {
      setSaving(false);
    }
  };

  const deleteRow = async () => {
    if (!selectedRowId || selectedRowId === '__new__') return;
    try {
      setLoading(true);
      await productsService.deleteProduct(selectedRowId, accessToken || undefined);
      toast.success('Produk berhasil dihapus');
      setSelectedRowId(null);
      setDeleteDialogOpen(false);
      resetAndLoad();
    } catch (error: any) {
      toast.error('Gagal menghapus: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  // ── Packaging group map — pre-computed via root-finding ─────────────────
  // Follow parentProductCode chains to find the root, group by root,
  // then check if group members are contiguous rows. Works for ANY sort order.
  const packagingGroups = useMemo(() => {
    const codeToIdx = new Map<string, number>();
    rows.forEach((r, i) => codeToIdx.set(String(r.code || ''), i));

    // Follow parent chain to root
    const findRoot = (idx: number): string => {
      let code = String(rows[idx].code || '');
      const visited = new Set<string>();
      while (true) {
        visited.add(code);
        const i = codeToIdx.get(code);
        if (i === undefined) return code;
        const parent = String(rows[i].parentProductCode || '');
        if (!parent || visited.has(parent) || !codeToIdx.has(parent)) return code;
        code = parent;
      }
    };

    // Group row indices by root code
    const groups = new Map<string, number[]>();
    rows.forEach((_, i) => {
      const root = findRoot(i);
      if (!groups.has(root)) groups.set(root, []);
      groups.get(root)!.push(i);
    });

    // Build merge map + chain map for contiguous groups only
    const mergeMap = new Map<number, { span: number } | 'hidden'>();
    const chainMap = new Map<number, number[]>(); // rowIndex → all group indices

    for (const [, indices] of Array.from(groups.entries())) {
      if (indices.length <= 1) continue;
      indices.sort((a: number, b: number) => a - b);
      const contiguous = indices.every((idx: number, i: number) => i === 0 || idx === indices[i - 1] + 1);
      if (!contiguous) continue;

      // Store chain for all members
      for (const idx of indices) chainMap.set(idx, indices);
      // First row shows name, rest hidden
      mergeMap.set(indices[0], { span: indices.length });
      for (let i = 1; i < indices.length; i++) mergeMap.set(indices[i], 'hidden');
    }

    return { mergeMap, chainMap };
  }, [rows]);

  const mergeCell = useCallback(
    (rowIndex: number, colKey: string) => {
      if (colKey !== 'name') return undefined;
      return packagingGroups.mergeMap.get(rowIndex);
    },
    [packagingGroups],
  );

  const getPackagingChain = useCallback(
    (rowIndex: number): string[] => {
      const indices = packagingGroups.chainMap.get(rowIndex);
      if (!indices) return [rows[rowIndex]?._id as string];
      return indices.map((i) => rows[i]._id as string);
    },
    [packagingGroups, rows],
  );

  // ── Cell renderer override (category + supplier selects only) ──────────
  const renderCellOverride = useCallback(
    (row: RowData, col: ColDef, editing: boolean): ReactNode | undefined => {
      // Category select — searchable combobox in edit mode
      if (col.key === 'categoryName' && editing) {
        const selectedName = String(editBuffer?.categoryName || '');
        return (
          <Popover open={catComboOpen} onOpenChange={setCatComboOpen}>
            <PopoverTrigger asChild>
              <button
                className="flex h-7 w-full items-center justify-between border-0 bg-transparent px-2 text-xs outline-none"
                type="button"
              >
                <span className="truncate">{selectedName || '-'}</span>
                <ChevronsUpDown className="ml-1 h-3 w-3 shrink-0 opacity-50" />
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-[200px] p-0" align="start">
              <Command>
                <CommandInput placeholder="Cari kelompok..." className="h-8 text-xs" />
                <CommandList>
                  <CommandEmpty className="py-2 text-xs">Tidak ditemukan</CommandEmpty>
                  <CommandGroup>
                    <CommandItem
                      value="-kosong-"
                      onSelect={() => {
                        setEditBuffer((prev) => prev ? { ...prev, categoryId: '', categoryName: '' } : prev);
                        setCatComboOpen(false);
                      }}
                    >
                      <span className="text-xs text-muted-foreground">-</span>
                    </CommandItem>
                    {categories.map((cat) => (
                      <CommandItem
                        key={cat.id}
                        value={cat.name}
                        onSelect={async () => {
                          setEditBuffer((prev) => prev ? { ...prev, categoryId: cat.id, categoryName: cat.name } : prev);
                          setCatComboOpen(false);
                          if (autoCode && editingRowId === '__new__') {
                            try {
                              const nextCode = await productsService.getNextCode(cat.id, accessToken || undefined);
                              setEditBuffer((prev) => prev ? { ...prev, code: nextCode } : prev);
                            } catch { /* silent */ }
                          }
                        }}
                      >
                        <Check className={cn('mr-1 h-3 w-3', Number(editBuffer?.categoryId) === cat.id ? 'opacity-100' : 'opacity-0')} />
                        <span className="text-xs">{cat.name}</span>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                </CommandList>
              </Command>
            </PopoverContent>
          </Popover>
        );
      }

      // Nama Barang — edit mode: F10 copies name from previous row
      if (col.key === 'name' && editing) {
        const currentIdx = rows.findIndex((r) => r._id === row._id);
        return (
          <input
            className="h-6 w-full border-0 bg-transparent px-2 text-xs outline-none"
            type="text"
            value={String(editBuffer?.name ?? '')}
            onChange={(e) => setEditBuffer((prev) => prev ? { ...prev, name: e.target.value } : prev)}
            placeholder="F10: Salin dari atas"
            onKeyDown={(e) => {
              if (e.key === 'F10') {
                e.preventDefault();
                const prevRow = currentIdx > 0 ? rows[currentIdx - 1] : null;
                if (prevRow) {
                  setEditBuffer((prev) => prev ? { ...prev, name: String(prevRow.name || '') } : prev);
                }
              }
              if (e.key === 'Enter') saveRow();
              if (e.key === 'Escape') cancelEdit();
            }}
          />
        );
      }

      // Satuan — edit mode: input with datalist autocomplete
      if (col.key === 'unit' && editing) {
        return (
          <>
            <input
              className="h-6 w-full border-0 bg-transparent px-2 text-xs outline-none"
              type="text"
              list="unit-suggestions"
              value={String(editBuffer?.unit ?? '')}
              onChange={(e) => setEditBuffer((prev) => prev ? { ...prev, unit: e.target.value } : prev)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') saveRow();
                if (e.key === 'Escape') cancelEdit();
              }}
            />
            <datalist id="unit-suggestions">
              {unitSuggestions.map((u) => (
                <option key={u} value={u} />
              ))}
            </datalist>
          </>
        );
      }

      // Kode Kemasan — edit mode: text input + F1 lookup button
      if (col.key === 'parentProductCode' && editing) {
        return (
          <div className="flex items-center w-full">
            <input
              className="h-6 flex-1 border-0 bg-transparent px-2 text-xs outline-none min-w-0"
              type="text"
              value={String(editBuffer?.parentProductCode || '')}
              onChange={(e) => setEditBuffer((prev) => prev ? { ...prev, parentProductCode: e.target.value } : prev)}
              onKeyDown={(e) => {
                if (e.key === 'F1') { e.preventDefault(); openProductLookup(); }
                if (e.key === 'Enter') saveRow();
                if (e.key === 'Escape') cancelEdit();
              }}
              placeholder="F1: Cari"
            />
            <button
              type="button"
              className="h-6 w-6 flex items-center justify-center text-muted-foreground hover:text-foreground flex-shrink-0"
              onClick={() => openProductLookup()}
              tabIndex={-1}
            >
              <Search className="h-3 w-3" />
            </button>
          </div>
        );
      }

      // Kode Kemasan — display mode: show code with package icon
      if (col.key === 'parentProductCode' && !editing) {
        const code = String(row.parentProductCode || '');
        if (!code) return <span className="block truncate px-2 text-xs" />;
        return (
          <span className="flex items-center gap-1 truncate px-2 text-xs">
            <Package className="h-3 w-3 text-muted-foreground flex-shrink-0" />
            {code}
          </span>
        );
      }

      // Supplier select — only in edit mode
      if (col.key === 'supplierCode' && editing) {
        return (
          <select
            className="h-7 w-full border-0 bg-transparent px-1 pr-5 text-xs outline-none"
            value={String(editBuffer?.supplierId ?? '')}
            onChange={(e) => {
              const supId = e.target.value;
              const sup = suppliers.find((s) => s.id === supId);
              setEditBuffer((prev) => prev ? { ...prev, supplierId: supId, supplierCode: sup?.code || '' } : prev);
            }}
          >
            <option value="">-</option>
            {suppliers.map((sup) => (
              <option key={sup.id} value={sup.id}>{sup.code} - {sup.name}</option>
            ))}
          </select>
        );
      }

      // Return undefined to let SpreadsheetGrid's DefaultCell handle everything else
      return undefined;
    },
    [editBuffer, categories, suppliers, editingRowId, accessToken, catComboOpen],
  );

  // ── VB6 toolbar handlers ───────────────────────────────────────────────
  const { openWindow } = useWindowStore();
  const hk = getHotkeyMap();
  const { printBarcode, isConnected: printerConnected } = usePrintServer();

  const handlePrint = () => {
    if (!selectedRowId) {
      toast.info('Pilih barang untuk cetak label barcode');
      return;
    }
    const product = rows.find((r) => r.id === selectedRowId);
    if (!product) return;
    const code = String(product.code || '');
    if (!code) {
      toast.info('Barang tidak memiliki kode');
      return;
    }
    if (printerConnected) {
      printBarcode(code);
      toast.success(`Mencetak barcode: ${code}`);
    } else {
      toast.info('Print server tidak terhubung');
    }
  };

  const handleOpenCategories = () => {
    openWindow('/categories', 'Data Kelompok Barang', { width: 900, height: 600 });
  };

  const handleExport = () => {
    // Export to CSV
    const header = COLUMNS.map((c) => c.label).join(',');
    const csvRows = rows
      .filter((r) => r._id !== '__new__')
      .map((r) => COLUMNS.map((c) => `"${String(r[c.key] ?? '').replace(/"/g, '""')}"`).join(','));
    const csv = [header, ...csvRows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `data-barang-${getServerToday()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Data barang berhasil di-export');
  };

  // F1 = Product lookup (when editing, only in active window)
  // F8 = Klp Barang (when not editing, only in active window)
  const isWindowActive = useWindowActive();
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (!isWindowActive) return;
      if (e.key === 'F1' && editingRowId) {
        e.preventDefault();
        openProductLookup();
      }
      if (e.key === hk.export) {
        e.preventDefault();
        handleOpenCategories();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [editingRowId, hk.export, isWindowActive]);

  // ── Toolbar mode ──────────────────────────────────────────────────────
  const toolbarMode: FormMode = editingRowId
    ? (editingRowId === '__new__' ? 'add' : 'edit')
    : 'view';

  return (
    <div className="relative flex h-full flex-col gap-1.5 p-3">
      {saving && <SavingOverlay message="Menyimpan data barang..." />}
      {/* Row 1: CRUD toolbar + right-side options */}
      <div className="flex items-center gap-2 flex-wrap">
        <CRUDToolbar
          mode={toolbarMode}
          onAdd={startAdd}
          onEdit={() => selectedRowId && startEdit(selectedRowId)}
          onSave={saveRow}
          onDelete={() => setDeleteDialogOpen(true)}
          onCancel={cancelEdit}
          onPrint={handlePrint}
          loading={loading}
          canEdit={!!selectedRowId}
          canDelete={!!selectedRowId}
          extraButtons={
            <ToolbarButton icon={FolderTree} label="Klp Barang" hotkey={hk.export} onClick={handleOpenCategories} />
          }
        />
        <div className="ml-auto flex items-center gap-2">
          <label className="flex items-center gap-1 text-xs">
            <Checkbox checked={autoCode} onCheckedChange={(v) => setAutoCode(!!v)} />
            Auto Kode
          </label>
          <label className="flex items-center gap-1 text-xs">
            <Checkbox checked={showInactive} onCheckedChange={(v) => setShowInactive(!!v)} />
            Non-Aktif
          </label>
          <label className="flex items-center gap-1 text-xs">
            <Checkbox checked={capitalize} onCheckedChange={(v) => setCapitalize(!!v)} />
            Kapital
          </label>
          <label className="flex items-center gap-1 text-xs">
            <Checkbox checked={aliasPanelOpen} onCheckedChange={() => toggleAliasPanel()} />
            Alias
          </label>
          <Button variant="outline" size="sm" onClick={handleExport} disabled={!!editingRowId} className="h-7 gap-1 text-xs">
            <FileSpreadsheet className="h-3 w-3" />
            Export
          </Button>
        </div>
      </div>

      {/* Row 2: Search + category filter */}
      <div className="flex items-center gap-1.5 flex-wrap">
        <select
          className="h-7 rounded border bg-background px-1.5 text-xs"
          value={searchField}
          onChange={(e) => setSearchField(e.target.value)}
          disabled={!!editingRowId}
        >
          <option value="all">Semua</option>
          <option value="code">Kode</option>
          <option value="name">Nama</option>
          <option value="barcode">Barcode</option>
        </select>
        <Input
          placeholder="Cari barang..."
          value={searchValue}
          onChange={(e) => setSearchValue(e.target.value)}
          className="h-7 w-[200px] text-xs"
          disabled={!!editingRowId}
        />
        <Popover open={categoryFilterOpen} onOpenChange={setCategoryFilterOpen}>
          <PopoverTrigger asChild>
            <Button variant="outline" size="sm" className="h-7 w-[160px] justify-between text-xs">
              {filterCategoryId
                ? categories.find((c) => c.id === filterCategoryId)?.name ?? 'Semua'
                : 'Semua Kelompok'}
              <ChevronsUpDown className="ml-1 h-3 w-3 opacity-50" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-[220px] p-0">
            <Command>
              <CommandInput placeholder="Cari kelompok barang..." />
              <CommandList className="max-h-[200px]">
                <CommandEmpty>Tidak ditemukan</CommandEmpty>
                <CommandGroup>
                  <CommandItem onSelect={() => { setFilterCategoryId(undefined); setCategoryFilterOpen(false); }}>
                    <Check className={`mr-2 h-4 w-4 ${!filterCategoryId ? 'opacity-100' : 'opacity-0'}`} />
                    Semua Kelompok
                  </CommandItem>
                  {categories.map((cat) => (
                    <CommandItem key={cat.id} onSelect={() => { setFilterCategoryId(cat.id); setCategoryFilterOpen(false); }}>
                      <Check className={`mr-2 h-4 w-4 ${filterCategoryId === cat.id ? 'opacity-100' : 'opacity-0'}`} />
                      {cat.name}
                    </CommandItem>
                  ))}
                </CommandGroup>
              </CommandList>
              <div className="border-t p-1">
                <button
                  type="button"
                  className="flex w-full items-center rounded-sm px-2 py-1.5 text-sm text-primary font-medium hover:bg-accent"
                  onClick={() => { setCategoryFilterOpen(false); handleOpenCategories(); }}
                >
                  <PlusCircle className="mr-2 h-4 w-4" /> Tambah Kelompok Baru
                </button>
              </div>
            </Command>
          </PopoverContent>
        </Popover>
        <Button variant="outline" size="sm" className="h-7 gap-1 text-xs" onClick={() => resetAndLoad()} disabled={!!editingRowId}>
          <Search className="h-3 w-3" />
          Cari
        </Button>
        {(filterCategoryId || searchValue) && (
          <Button variant="ghost" size="sm" className="h-7 gap-1 text-xs" onClick={() => { setFilterCategoryId(undefined); setSearchValue(''); }}>
            <X className="h-3 w-3" />
            Reset
          </Button>
        )}
      </div>

      {/* ── Spreadsheet + Alias Panel container ──────────────────────────── */}
      <div className="flex flex-1 gap-0 overflow-hidden">
        <SpreadsheetGrid
          columns={COLUMNS}
          rows={rows}
          selectedRowId={selectedRowId}
          editingRowId={editingRowId}
          editBuffer={editBuffer}
          onSelectRow={setSelectedRowId}
          onStartEdit={startEdit}
          onUpdateBuffer={updateBuffer}
          onSaveRow={saveRow}
          onCancelEdit={cancelEdit}
          onLoadMore={loadMore}
          loading={loading}
          hasMore={hasMore}
          loadingMore={loadingMore}
          renderCellOverride={renderCellOverride}
          mergeCell={mergeCell}
          sortKey={sortBy}
          sortOrder={sortOrder}
          onSort={handleSort}
          infoBar={<span>{rows.filter((r) => r._id !== '__new__').length} / {total} barang</span>}
        />

        {/* ── Alias Side Panel ──────────────────────────────────────────────── */}
        {aliasPanelOpen && (
          <div className="w-[300px] flex-shrink-0 border rounded-md ml-2 flex flex-col bg-background">
            {/* Panel header */}
            <div className="flex items-center justify-between border-b px-3 py-2 bg-muted/50">
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-semibold truncate">Alias Barcode</h3>
                {selectedRowId && selectedRowId !== '__new__' && (
                  <p className="text-xs text-muted-foreground truncate">
                    {rows.find((r) => r._id === selectedRowId)?.code as string} — {rows.find((r) => r._id === selectedRowId)?.name as string}
                  </p>
                )}
              </div>
              <Button variant="ghost" size="sm" className="h-7 w-7 p-0 ml-1" onClick={toggleAliasPanel}>
                <X className="h-4 w-4" />
              </Button>
            </div>

            {/* Panel body */}
            <div className="flex-1 overflow-y-auto px-3 py-2">
              {!selectedRowId || selectedRowId === '__new__' ? (
                <p className="text-sm text-muted-foreground text-center py-8">Pilih produk terlebih dahulu</p>
              ) : aliases.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-8">Belum ada alias</p>
              ) : (
                <div className="space-y-1">
                  {aliases.map((a) => (
                    <div key={a.id} className="flex items-center justify-between rounded-md px-2 py-1.5 hover:bg-muted/50">
                      <span className="text-sm font-mono truncate">{a.aliasCode}</span>
                      <Button variant="ghost" size="sm" className="h-7 w-7 p-0 text-destructive hover:text-destructive flex-shrink-0" onClick={() => removeAlias(a.id)} disabled={aliasLoading}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Panel footer — add alias input */}
            {selectedRowId && selectedRowId !== '__new__' && (
              <div className="border-t px-3 py-2 space-y-1.5">
                <div className="flex gap-1.5">
                  <Input
                    placeholder="Kode barcode alias..."
                    value={newAlias}
                    onChange={(e) => setNewAlias(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') addAlias(); }}
                    className="flex-1 h-8 text-sm"
                  />
                  <Button onClick={addAlias} disabled={aliasLoading || !newAlias.trim()} size="sm" className="h-8">
                    <Plus className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 px-2"
                    onClick={() => setAliasCameraOpen(true)}
                    title="Scan barcode dengan kamera"
                  >
                    <Camera className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}
            <CameraScanner
              open={aliasCameraOpen}
              onScan={(code) => { setNewAlias(code); setAliasCameraOpen(false); }}
              onClose={() => setAliasCameraOpen(false)}
            />
          </div>
        )}
      </div>

      {/* Delete Dialog */}
      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Hapus Produk</DialogTitle>
            <DialogDescription>
              Yakin ingin menghapus produk <strong>{rows.find((r) => r._id === selectedRowId)?.name as string}</strong>?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteDialogOpen(false)}>Batal</Button>
            <Button variant="destructive" onClick={deleteRow} disabled={loading}>
              {loading ? 'Menghapus...' : 'Hapus'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Product Lookup Dialog (F1 on Kode Kemasan) */}
      <Dialog open={productLookupOpen} onOpenChange={(open) => { if (!open) { setLookupSearch(''); setLookupResults([]); } setProductLookupOpen(open); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Cari Barang — Kode Kemasan</DialogTitle>
            <DialogDescription>Pilih produk induk untuk satuan bertingkat. Tekan F1 pada kolom Kode Kemasan untuk membuka.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Input
              placeholder="Cari kode / nama barang..."
              value={lookupSearch}
              onChange={(e) => searchLookupProducts(e.target.value)}
              autoFocus
              className="text-sm"
            />
            <div className="max-h-[300px] overflow-y-auto rounded-md border">
              {lookupLoading ? (
                <p className="p-3 text-sm text-muted-foreground text-center">Mencari...</p>
              ) : lookupResults.length === 0 ? (
                <p className="p-3 text-sm text-muted-foreground text-center">
                  {lookupSearch ? 'Tidak ditemukan' : 'Ketik untuk mencari barang'}
                </p>
              ) : (
                lookupResults.map((p) => (
                  <button
                    key={p.id}
                    className="w-full flex items-center gap-2 px-3 py-2 text-left text-sm hover:bg-accent transition-colors border-b last:border-b-0"
                    onClick={() => handleSelectLookupProduct(p)}
                  >
                    <span className="font-mono text-xs w-[100px] flex-shrink-0">{p.code}</span>
                    <span className="truncate">{p.name}</span>
                    <span className="text-xs text-muted-foreground ml-auto flex-shrink-0">{p.unit}</span>
                  </button>
                ))
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

    </div>
  );
}
