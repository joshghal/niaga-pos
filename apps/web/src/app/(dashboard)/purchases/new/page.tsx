'use client';

import { useCallback, useState, useEffect, useRef, useMemo, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { useWindowContainer } from '@/components/window-manager/window-context';
import { toast } from 'sonner';
import { useSearchParams } from 'next/navigation';
import { PurchaseType } from '@kompres/shared';
import { usePurchaseStore } from '@/hooks/use-purchase-store';
import { useAuthStore } from '@/hooks/use-auth';
import { useHotkeys } from '@/hooks/use-hotkeys';
import { useWindowStore } from '@/hooks/use-window-store';
import { routeRegistry } from '@/components/window-manager/registry';
import { purchasesService } from '@/services/purchases.service';
import { suppliersService } from '@/services/suppliers.service';
import { productsService, type Product } from '@/services/products.service';
import { getServerNow } from '@/lib/server-time';
import { cn } from '@/lib/utils';
import { SavingOverlay } from '@/components/shared/saving-overlay';
import { ComboboxSearch } from '@/components/shared/combobox-search';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useScanner } from '@/hooks/use-scanner';
import { CameraScanner } from '@/components/shared/camera-scanner';
import {
  Search, Save, Trash2, X, Users, Calculator,
  History, FileText, Package, Camera,
} from 'lucide-react';

function formatNumber(n: number): string {
  return new Intl.NumberFormat('id-ID').format(n);
}

function generateInvoiceNumber(prefix = 'NB'): string {
  const now = getServerNow();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yy = String(now.getFullYear()).slice(-2);
  const hh = String(now.getHours()).padStart(2, '0');
  const mi = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  return `${prefix}-${dd}${mm}${yy}-${hh}${mi}${ss}`;
}

// Editable cell fields in order for Tab/Enter navigation
const EDITABLE_FIELDS = [
  'code', 'purchasePrice', 'sellPrice',
  'disc1', 'disc2', 'disc3', 'disc4', 'taxPct', 'qty',
] as const;

type EditableField = (typeof EDITABLE_FIELDS)[number];

function cellId(row: number, field: string) {
  return `pur-cell-${row}-${field}`;
}

export default function NewPurchasePage() {
  const searchParams = useSearchParams();
  const openWindow = useWindowStore((s) => s.openWindow);

  // Store selectors
  const addItem = usePurchaseStore((s) => s.addItem);
  const items = usePurchaseStore((s) => s.items);
  const removeItem = usePurchaseStore((s) => s.removeItem);
  const supplierId = usePurchaseStore((s) => s.supplierId);
  const setSupplierId = usePurchaseStore((s) => s.setSupplierId);
  const purchaseType = usePurchaseStore((s) => s.purchaseType);
  const setPurchaseType = usePurchaseStore((s) => s.setPurchaseType);
  const downPayment = usePurchaseStore((s) => s.downPayment);
  const setDownPayment = usePurchaseStore((s) => s.setDownPayment);
  const purchaseDate = usePurchaseStore((s) => s.purchaseDate);
  const setPurchaseDate = usePurchaseStore((s) => s.setPurchaseDate);
  const invoiceNumber = usePurchaseStore((s) => s.invoiceNumber);
  const setInvoiceNumber = usePurchaseStore((s) => s.setInvoiceNumber);
  const dueDate = usePurchaseStore((s) => s.dueDate);
  const setDueDate = usePurchaseStore((s) => s.setDueDate);
  const notes = usePurchaseStore((s) => s.notes);
  const setNotes = usePurchaseStore((s) => s.setNotes);
  const koreksiId = usePurchaseStore((s) => s.koreksiId);
  const setKoreksiId = usePurchaseStore((s) => s.setKoreksiId);
  const showSellPrices = usePurchaseStore((s) => s.showSellPrices);
  const setShowSellPrices = usePurchaseStore((s) => s.setShowSellPrices);
  const updateItemPrice = usePurchaseStore((s) => s.updateItemPrice);
  const updateItemSellPrice = usePurchaseStore((s) => s.updateItemSellPrice);
  const updateItemDiscount = usePurchaseStore((s) => s.updateItemDiscount);
  const updateItemTaxPct = usePurchaseStore((s) => s.updateItemTaxPct);
  const updateItemQty = usePurchaseStore((s) => s.updateItemQty);
  const updateItemField = usePurchaseStore((s) => s.updateItemField);
  const loadFromPurchase = usePurchaseStore((s) => s.loadFromPurchase);
  const grandTotal = usePurchaseStore((s) => s.getGrandTotal());
  const clear = usePurchaseStore((s) => s.clear);
  const accessToken = useAuthStore((s) => s.accessToken);

  // Set of product IDs already in the purchase for duplicate prevention
  const addedProductIds = useMemo(() => new Set(items.map((i) => i.productId)), [items]);

  const [saving, setSaving] = useState(false);
  const [createKasEntry, setCreateKasEntry] = useState(false);
  const [isValidation, setIsValidation] = useState(false);
  const [koreksiDialogOpen, setKoreksiDialogOpen] = useState(false);
  const [koreksiSearch, setKoreksiSearch] = useState('');
  const [koreksiResults, setKoreksiResults] = useState<any[]>([]);
  const [koreksiLoading, setKoreksiLoading] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Check if product already exists in items
  const isProductInItems = useCallback((productId: string, excludeRowIndex?: number) => {
    return usePurchaseStore.getState().items.some((item, idx) => item.productId === productId && idx !== excludeRowIndex);
  }, []);

  // Barcode scan handler for camera/hardware scanner
  const handleBarcodeScan = useCallback(async (input: string) => {
    if (!input.trim()) return;
    let barcode = input.trim();
    let qty: number | undefined;
    const wildcardMatch = barcode.match(/^(\d+)\*(.+)$/);
    if (wildcardMatch) {
      qty = parseInt(wildcardMatch[1], 10);
      barcode = wildcardMatch[2];
    }
    try {
      const product: Product = await productsService.lookupProduct(barcode, accessToken || '');
      if (isProductInItems(product.id)) {
        toast.error(`Barang "${product.code} - ${product.name}" sudah ada di daftar`);
        return;
      }
      const costPriceNum = Number(product.costPrice);
      const sellPrice1 = Number(product.sellPrice1);
      const margin = costPriceNum > 0 ? ((sellPrice1 - costPriceNum) / costPriceNum) * 100 : 0;
      addItem({
        productId: product.id,
        code: product.code,
        name: product.name,
        unit: product.unit,
        purchasePrice: costPriceNum,
        sellPrice: sellPrice1,
        taxPct: product.taxRate ?? 0,
        lastPurchasePrice: costPriceNum,
        margin: Math.round(margin * 100) / 100,
        sellPrice2: Number(product.sellPrice2 ?? 0),
        sellPrice3: Number(product.sellPrice3 ?? 0),
        sellPrice4: Number(product.sellPrice4 ?? 0),
        qty,
      });
      setTimeout(() => {
        const newRowIdx = usePurchaseStore.getState().items.length - 1;
        const el = document.getElementById(cellId(newRowIdx, 'purchasePrice'));
        el?.focus();
        if (el instanceof HTMLInputElement) el.select();
      }, 50);
    } catch {
      toast.error(`Barang tidak ditemukan: ${barcode}`);
    }
  }, [accessToken, addItem, isProductInItems]);

  const { cameraOpen, openCamera, closeCamera, handleCameraScan } = useScanner({
    onScan: handleBarcodeScan,
    hardware: false, // Purchases page uses inline code inputs, don't intercept typing
  });

  // Track inline editing: each row has its own code input state
  const [rowCodes, setRowCodes] = useState<Record<number, string>>({});
  const gridRef = useRef<HTMLTableElement>(null);

  // Helper to open a window from registry
  const openRoute = useCallback((route: string) => {
    const entry = routeRegistry[route];
    if (entry) {
      openWindow(route, entry.title, entry.defaultSize);
    }
  }, [openWindow]);

  // Hotkeys
  useHotkeys({
    f1: () => {
      // Focus the first empty code cell, or the last row code
      const rowCount = usePurchaseStore.getState().items.length;
      const targetRow = rowCount; // empty row at bottom
      const el = document.getElementById(cellId(targetRow, 'code'));
      el?.focus();
    },
    f4: () => handleSave(),
    f5: () => {
      if (koreksiId) handleDelete();
    },
    f6: () => handleCancel(),
    f8: () => openRoute('/suppliers'),
    f9: () => openRoute('/calculator'),
    f10: () => openRoute('/purchases'),
    f11: () => openRoute('/reports/purchases'),
    f12: () => openRoute('/products'),
    escape: () => false,
  });

  // Pre-fill from PO conversion
  useEffect(() => {
    const fromOrder = searchParams.get('fromOrder');
    const fromSupplierId = searchParams.get('supplierId');
    if (fromOrder) {
      try {
        const orderItems = JSON.parse(fromOrder) as Array<{
          productId: string; code: string; name: string; unit: string; qty: number; purchasePrice: number;
        }>;
        orderItems.forEach((oi) => {
          addItem({
            productId: oi.productId,
            code: oi.code,
            name: oi.name,
            unit: oi.unit,
            purchasePrice: oi.purchasePrice,
            qty: oi.qty,
          });
        });
      } catch { /* ignore parse errors */ }
    }
    if (fromSupplierId) {
      setSupplierId(fromSupplierId);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchSuppliers = useCallback(async (search: string) => {
    try {
      const res = await suppliersService.getSuppliers({ search, limit: 20 }, accessToken || '');
      return (res?.data ?? []).map((s) => ({
        value: s.id,
        label: `${s.code} - ${s.name}`,
      }));
    } catch {
      return [];
    }
  }, [accessToken]);

  // Product lookup for inline grid
  const handleProductLookup = useCallback(async (code: string, rowIndex: number) => {
    if (!code.trim()) return;
    try {
      const product: Product = await productsService.lookupProduct(code.trim(), accessToken || '');
      if (isProductInItems(product.id)) {
        toast.error(`Barang "${product.code} - ${product.name}" sudah ada di daftar`);
        setRowCodes((prev) => { const next = { ...prev }; delete next[rowIndex]; return next; });
        return;
      }
      const costPriceNum = Number(product.costPrice);
      const sellPrice1 = Number(product.sellPrice1);
      const margin = costPriceNum > 0 ? ((sellPrice1 - costPriceNum) / costPriceNum) * 100 : 0;

      addItem({
        productId: product.id,
        code: product.code,
        name: product.name,
        unit: product.unit,
        purchasePrice: costPriceNum,
        sellPrice: sellPrice1,
        taxPct: product.taxRate ?? 0,
        lastPurchasePrice: costPriceNum,
        margin: Math.round(margin * 100) / 100,
        sellPrice2: Number(product.sellPrice2 ?? 0),
        sellPrice3: Number(product.sellPrice3 ?? 0),
        sellPrice4: Number(product.sellPrice4 ?? 0),
      });

      // Clear this row code and focus purchasePrice on the new row
      setRowCodes((prev) => {
        const next = { ...prev };
        delete next[rowIndex];
        return next;
      });

      // Focus purchasePrice on the newly added row (which is now at items.length position)
      setTimeout(() => {
        const newRowIdx = usePurchaseStore.getState().items.length - 1;
        const el = document.getElementById(cellId(newRowIdx, 'purchasePrice'));
        el?.focus();
        if (el instanceof HTMLInputElement) el.select();
      }, 50);
    } catch {
      toast.error('Barang tidak ditemukan');
      setRowCodes((prev) => { const next = { ...prev }; delete next[rowIndex]; return next; });
    }
  }, [accessToken, addItem, isProductInItems]);

  // Replace existing row's product by code lookup
  const handleProductLookupReplace = useCallback(async (code: string, rowIndex: number) => {
    if (!code.trim()) return;
    try {
      const product: Product = await productsService.lookupProduct(code.trim(), accessToken || '');
      if (isProductInItems(product.id, rowIndex)) {
        toast.error(`Barang "${product.code} - ${product.name}" sudah ada di daftar`);
        setRowCodes((prev) => { const next = { ...prev }; delete next[rowIndex]; return next; });
        return;
      }
      const costPriceNum = Number(product.costPrice);
      const sellPrice1 = Number(product.sellPrice1);
      const margin = costPriceNum > 0 ? ((sellPrice1 - costPriceNum) / costPriceNum) * 100 : 0;

      updateItemField(rowIndex, 'productId', product.id);
      updateItemField(rowIndex, 'code', product.code);
      updateItemField(rowIndex, 'name', product.name);
      updateItemField(rowIndex, 'unit', product.unit);
      updateItemPrice(rowIndex, costPriceNum);
      updateItemSellPrice(rowIndex, sellPrice1);
      updateItemTaxPct(rowIndex, product.taxRate ?? 0);
      updateItemField(rowIndex, 'lastPurchasePrice', costPriceNum);
      updateItemField(rowIndex, 'margin', Math.round(margin * 100) / 100);
      updateItemField(rowIndex, 'sellPrice2', Number(product.sellPrice2 ?? 0));
      updateItemField(rowIndex, 'sellPrice3', Number(product.sellPrice3 ?? 0));
      updateItemField(rowIndex, 'sellPrice4', Number(product.sellPrice4 ?? 0));

      setRowCodes((prev) => { const next = { ...prev }; delete next[rowIndex]; return next; });

      setTimeout(() => {
        const el = document.getElementById(cellId(rowIndex, 'purchasePrice'));
        el?.focus();
        if (el instanceof HTMLInputElement) el.select();
      }, 50);
    } catch {
      toast.error('Barang tidak ditemukan');
      setRowCodes((prev) => { const next = { ...prev }; delete next[rowIndex]; return next; });
    }
  }, [accessToken, updateItemField, updateItemPrice, updateItemSellPrice, updateItemTaxPct, isProductInItems]);

  // Navigate cells: Enter on qty → next row code, Enter on other fields → next editable
  const handleCellKeyDown = useCallback((
    e: React.KeyboardEvent<HTMLInputElement>,
    rowIndex: number,
    field: EditableField,
  ) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (field === 'code') {
        // Product lookup
        const code = rowCodes[rowIndex] ?? '';
        handleProductLookup(code, rowIndex);
        return;
      }
      if (field === 'qty') {
        // Move to next row's code
        const nextRow = rowIndex + 1;
        const totalItems = usePurchaseStore.getState().items.length;
        const targetId = nextRow >= totalItems
          ? cellId(totalItems, 'code') // empty row
          : cellId(nextRow, 'code');
        setTimeout(() => {
          const el = document.getElementById(targetId);
          el?.focus();
          if (el instanceof HTMLInputElement) el.select();
        }, 30);
        return;
      }
      // Move to next editable field in same row
      const fieldIdx = EDITABLE_FIELDS.indexOf(field);
      if (fieldIdx >= 0 && fieldIdx < EDITABLE_FIELDS.length - 1) {
        const nextField = EDITABLE_FIELDS[fieldIdx + 1];
        setTimeout(() => {
          const el = document.getElementById(cellId(rowIndex, nextField));
          el?.focus();
          if (el instanceof HTMLInputElement) el.select();
        }, 30);
      }
    } else if (e.key === 'Tab' && !e.shiftKey) {
      // Tab to next editable field
      const fieldIdx = EDITABLE_FIELDS.indexOf(field);
      if (fieldIdx >= 0 && fieldIdx < EDITABLE_FIELDS.length - 1) {
        e.preventDefault();
        const nextField = EDITABLE_FIELDS[fieldIdx + 1];
        setTimeout(() => {
          const el = document.getElementById(cellId(rowIndex, nextField));
          el?.focus();
          if (el instanceof HTMLInputElement) el.select();
        }, 30);
      }
    } else if (e.key === 'Escape') {
      (e.target as HTMLInputElement).blur();
    }
  }, [rowCodes, handleProductLookup]);

  // Commit cell value on blur
  const handleCellBlur = useCallback((
    value: string,
    rowIndex: number,
    field: EditableField,
  ) => {
    if (field === 'code') return; // code is handled by Enter
    const num = Number(value) || 0;
    switch (field) {
      case 'purchasePrice': updateItemPrice(rowIndex, num); break;
      case 'sellPrice': updateItemSellPrice(rowIndex, num); break;
      case 'disc1': updateItemDiscount(rowIndex, 1, num); break;
      case 'disc2': updateItemDiscount(rowIndex, 2, num); break;
      case 'disc3': updateItemDiscount(rowIndex, 3, num); break;
      case 'disc4': updateItemDiscount(rowIndex, 4, num); break;
      case 'taxPct': updateItemTaxPct(rowIndex, num); break;
      case 'qty': updateItemQty(rowIndex, Math.max(1, num)); break;
    }
  }, [updateItemPrice, updateItemSellPrice, updateItemDiscount, updateItemTaxPct, updateItemQty]);

  // Sell price level fields commit
  const handleSellPriceLevelBlur = useCallback((value: string, rowIndex: number, level: number) => {
    const num = Number(value) || 0;
    const fieldMap: Record<number, 'sellPrice' | 'sellPrice2' | 'sellPrice3' | 'sellPrice4' | 'sellPrice5'> = {
      1: 'sellPrice', 2: 'sellPrice2', 3: 'sellPrice3', 4: 'sellPrice4', 5: 'sellPrice5',
    };
    updateItemField(rowIndex, fieldMap[level], num);
  }, [updateItemField]);

  // Save
  const handleSave = async () => {
    const state = usePurchaseStore.getState();
    if (!state.supplierId) {
      toast.error('Pilih supplier terlebih dahulu');
      return;
    }
    if (state.items.length === 0) {
      toast.error('Belum ada barang');
      return;
    }

    let effectiveDueDate = state.dueDate;
    if (state.purchaseType === PurchaseType.KREDIT && !state.dueDate) {
      const defaultDueDate = getServerNow();
      defaultDueDate.setDate(defaultDueDate.getDate() + 30);
      effectiveDueDate = defaultDueDate.toISOString().slice(0, 10);
      setDueDate(effectiveDueDate);
    }

    setSaving(true);
    try {
      const dto = {
        supplierId: state.supplierId,
        purchaseType: state.purchaseType,
        taxRate: state.taxRate,
        downPayment: state.purchaseType === PurchaseType.KREDIT ? state.downPayment : undefined,
        dueDate: state.purchaseType === PurchaseType.KREDIT ? effectiveDueDate : undefined,
        invoiceNumber: state.invoiceNumber || undefined,
        createKasEntry: createKasEntry || undefined,
        isValidation: isValidation || undefined,
        details: state.items.map((i) => ({
          productId: i.productId,
          quantity: i.qty,
          purchasePrice: i.purchasePrice,
          sellPrice: i.sellPrice || undefined,
          discount1: i.disc1,
          discount2: i.disc2,
          discount3: i.disc3,
          discount4: i.disc4,
          taxPct: i.taxPct || undefined,
        })),
      };

      if (state.koreksiId) {
        await purchasesService.updatePurchase(state.koreksiId, dto, accessToken || '');
        toast.success('Pembelian berhasil diperbarui');
      } else {
        const result = await purchasesService.createPurchase(dto, accessToken || '');
        toast.success(`Pembelian berhasil: ${result?.invoiceNumber ?? ''}`);
      }
      clear();
    } catch (err: any) {
      toast.error(err.message || 'Gagal menyimpan pembelian');
    } finally {
      setSaving(false);
    }
  };

  // Delete (koreksi mode only)
  const handleDelete = async () => {
    if (!koreksiId) return;
    if (!confirm('Hapus pembelian ini?')) return;
    setDeleting(true);
    try {
      await purchasesService.updatePurchase(koreksiId, { details: [] } as any, accessToken || '');
      toast.success('Pembelian dihapus');
      clear();
    } catch (err: any) {
      toast.error(err.message || 'Gagal menghapus');
    } finally {
      setDeleting(false);
    }
  };

  // Cancel
  const handleCancel = () => {
    clear();
    setCreateKasEntry(false);
    setIsValidation(false);
    setRowCodes({});
  };

  // Otomatis invoice
  const handleOtomatis = () => {
    setInvoiceNumber(generateInvoiceNumber(isValidation ? 'NV' : 'NB'));
  };

  // Validasi toggle
  const handleValidasiToggle = (checked: boolean) => {
    setIsValidation(checked);
    if (checked) {
      setInvoiceNumber(generateInvoiceNumber('NV'));
    }
  };

  // Koreksi search — auto-load on dialog open
  const handleKoreksiSearch = async (searchOverride?: string) => {
    setKoreksiLoading(true);
    try {
      const res = await purchasesService.listPurchases(
        { search: searchOverride ?? koreksiSearch, limit: '20', sortBy: 'createdAt', sortOrder: 'desc' },
        accessToken || '',
      );
      setKoreksiResults(res?.data ?? []);
    } catch {
      setKoreksiResults([]);
    } finally {
      setKoreksiLoading(false);
    }
  };

  const handleKoreksiSelect = async (purchase: any) => {
    try {
      const full = await purchasesService.getPurchase(purchase.id, accessToken || '');
      const data = full?.data ?? full;
      loadFromPurchase(data);
      setKoreksiDialogOpen(false);
      setKoreksiSearch('');
      setKoreksiResults([]);
    } catch (err: any) {
      toast.error(err.message || 'Gagal memuat pembelian');
    }
  };

  // Toolbar buttons definition
  const toolbarButtons = [
    { label: 'Cari', icon: Search, key: 'F1', action: () => {
      const rowCount = usePurchaseStore.getState().items.length;
      const el = document.getElementById(cellId(rowCount, 'code'));
      el?.focus();
    }},
    { label: 'Simpan', icon: Save, key: 'F4', action: handleSave, disabled: saving },
    { label: 'Hapus', icon: Trash2, key: 'F5', action: handleDelete, disabled: !koreksiId || deleting },
    { label: 'Batal', icon: X, key: 'F6', action: handleCancel },
    null, // separator
    { label: 'Supplier', icon: Users, key: 'F8', action: () => openRoute('/suppliers') },
    { label: 'Kalkulator', icon: Calculator, key: 'F9', action: () => openRoute('/calculator') },
    { label: 'Histori', icon: History, key: 'F10', action: () => openRoute('/purchases') },
    { label: 'Lap.Beli', icon: FileText, key: 'F11', action: () => openRoute('/reports/purchases') },
    { label: 'Barang', icon: Package, key: 'F12', action: () => openRoute('/products') },
    null, // separator
    { label: 'Kamera', icon: Camera, key: '', action: openCamera },
  ];

  return (
    <div className="relative flex h-full flex-col text-sm">
      {saving && <SavingOverlay message="Menyimpan pembelian..." />}
      {/* Toolbar */}
      <div className="flex items-center gap-1 border-b bg-muted/40 px-3 py-1.5">
        {toolbarButtons.map((btn, i) => {
          if (!btn) return <div key={i} className="mx-0.5 h-7 border-l" />;
          const Icon = btn.icon;
          return (
            <button
              key={btn.label}
              className="flex flex-col items-center gap-0.5 rounded px-2 py-1 text-[10px] transition-colors hover:bg-accent disabled:opacity-40"
              onClick={btn.action}
              disabled={btn.disabled}
              aria-label={btn.label}
            >
              <Icon className="h-4 w-4" />
              <span>{btn.label} <kbd className="opacity-50">{btn.key}</kbd></span>
            </button>
          );
        })}
      </div>

      {/* Grand Total — VB6: large red right-aligned between toolbar and form */}
      <div className="border-b bg-card px-4 py-2 text-right">
        <span className="text-3xl font-bold font-mono text-primary tracking-tight">
          Rp{formatNumber(grandTotal)}
        </span>
      </div>

      {/* Header Section — form fields in bordered card */}
      <div className="border-b bg-card px-4 py-2.5">
        {/* Row 1: Invoice + Supplier */}
        <div className="flex items-center gap-2 mb-2">
          <Label className="w-20 shrink-0 text-xs font-semibold">No. Faktur</Label>
          <Input className="h-7 w-[180px] text-xs" placeholder="Nomor Faktur" value={invoiceNumber} onChange={(e) => setInvoiceNumber(e.target.value)} disabled={!!koreksiId} />
          <Button variant="secondary" size="sm" className="h-7 shrink-0 text-xs" onClick={handleOtomatis} disabled={!!koreksiId || isValidation}>Otomatis</Button>
          <Button variant="secondary" size="sm" className="h-7 shrink-0 text-xs" onClick={() => { setKoreksiDialogOpen(true); handleKoreksiSearch(''); }} disabled={isValidation}>Koreksi</Button>
          <div className="mx-2 h-5 border-l" />
          <Label className="shrink-0 text-xs font-semibold">Supplier</Label>
          <div className="w-[250px]" data-purchase-supplier>
            <ComboboxSearch placeholder="Pilih Supplier" fetchFn={fetchSuppliers} onChange={setSupplierId} value={supplierId || undefined} />
          </div>
          {koreksiId && <span className="ml-2 rounded bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700">Koreksi: {invoiceNumber}</span>}
        </div>
        {/* Row 2: Date + Payment type */}
        <div className="flex items-center gap-2">
          <Label className="w-20 shrink-0 text-xs font-semibold">Tanggal</Label>
          <Input type="date" className="h-7 w-[130px] px-2 py-0 text-xs" value={purchaseDate} onChange={(e) => setPurchaseDate(e.target.value)} />
          <div className="mx-2 h-5 border-l" />
          <Label className="shrink-0 text-xs font-semibold">Jenis</Label>
          <RadioGroup value={purchaseType} onValueChange={(v) => setPurchaseType(v as PurchaseType)} className="flex gap-3">
            <div className="flex items-center gap-1">
              <RadioGroupItem value={PurchaseType.TUNAI} id="pur-tunai" />
              <Label htmlFor="pur-tunai" className="cursor-pointer text-xs">Tunai</Label>
            </div>
            <div className="flex items-center gap-1">
              <RadioGroupItem value={PurchaseType.KREDIT} id="pur-kredit" />
              <Label htmlFor="pur-kredit" className="cursor-pointer text-xs">Kredit</Label>
            </div>
          </RadioGroup>
          <div className="mx-2 h-5 border-l" />
          <div className="flex items-center gap-1.5">
            <Checkbox id="create-kas" checked={createKasEntry} onCheckedChange={(c) => setCreateKasEntry(!!c)} />
            <Label htmlFor="create-kas" className="cursor-pointer text-xs">Potong Kas</Label>
          </div>
          <div className="flex items-center gap-1.5">
            <Checkbox id="is-validation" checked={isValidation} onCheckedChange={(c) => handleValidasiToggle(!!c)} />
            <Label htmlFor="is-validation" className="cursor-pointer text-xs">Validasi</Label>
          </div>
        </div>
      </div>

      {/* Inline-Editable Grid */}
      <div className="flex-1 overflow-x-auto overflow-y-auto border-b">
        <table ref={gridRef} className="text-xs border-collapse" style={{ tableLayout: 'fixed', width: showSellPrices ? 1530 : 1030 }}>
          <colgroup>
            <col style={{ width: 30 }} />
            <col style={{ width: 100 }} />
            <col style={{ width: 180 }} />
            <col style={{ width: 50 }} />
            <col style={{ width: 100 }} />
            <col style={{ width: 100 }} />
            <col style={{ width: 55 }} />
            <col style={{ width: 55 }} />
            <col style={{ width: 55 }} />
            <col style={{ width: 55 }} />
            <col style={{ width: 50 }} />
            <col style={{ width: 65 }} />
            <col style={{ width: 110 }} />
            {showSellPrices && (
              <>
                <col style={{ width: 100 }} />
                <col style={{ width: 100 }} />
                <col style={{ width: 100 }} />
                <col style={{ width: 100 }} />
                <col style={{ width: 100 }} />
              </>
            )}
            <col style={{ width: 25 }} />
          </colgroup>
          <thead className="sticky top-0 z-10">
            <tr className="border-b-2 border-foreground/20 bg-secondary text-secondary-foreground">
              <th className="sticky left-0 z-20 overflow-hidden bg-secondary p-1.5 text-center font-semibold">No</th>
              <th className="sticky left-[30px] z-20 overflow-hidden bg-secondary p-1.5 text-left font-semibold">Kode Barang</th>
              <th className="sticky left-[130px] z-20 overflow-hidden bg-secondary p-1.5 text-left font-semibold">Nama Barang</th>
              <th className="sticky left-[310px] z-20 overflow-hidden bg-secondary p-1.5 text-left font-semibold border-r">Satuan</th>
              <th className="p-1.5 text-right font-semibold">Harga Beli</th>
              <th className="p-1.5 text-right font-semibold">Harga Jual Umum</th>
              <th className="p-1.5 text-right font-semibold">Disc1</th>
              <th className="p-1.5 text-right font-semibold">Disc2</th>
              <th className="p-1.5 text-right font-semibold">Disc3</th>
              <th className="p-1.5 text-right font-semibold">Disc4</th>
              <th className="p-1.5 text-right font-semibold">PPN</th>
              <th className="p-1.5 text-right font-semibold">Jumlah</th>
              <th className="p-1.5 text-right font-semibold">SubTotal</th>
              {showSellPrices && (
                <>
                  <th className="p-1.5 text-right font-semibold">Harga Jual 1</th>
                  <th className="p-1.5 text-right font-semibold">Harga Jual 2</th>
                  <th className="p-1.5 text-right font-semibold">Harga Jual 3</th>
                  <th className="p-1.5 text-right font-semibold">Harga Jual 4</th>
                  <th className="p-1.5 text-right font-semibold">Harga Jual 5</th>
                </>
              )}
              <th className="p-1.5"></th>
            </tr>
          </thead>
          <tbody>
            {items.map((item, idx) => (
              <tr key={`${item.productId}-${idx}`} className={cn('border-b hover:bg-accent/40', idx % 2 === 1 && 'bg-muted/20')}>
                <td className="sticky left-0 z-10 overflow-hidden bg-background p-1 text-center text-muted-foreground">{idx + 1}</td>
                <td className="sticky left-[30px] z-10 bg-background p-1">
                  <ProductCodeInput
                    id={cellId(idx, 'code')}
                    value={item.code}
                    accessToken={accessToken || ''}
                    excludeIds={addedProductIds}
                    onSelect={(product) => {
                      if (isProductInItems(product.id, idx)) {
                        toast.error(`Barang "${product.code} - ${product.name}" sudah ada di daftar`);
                        return false;
                      }
                      const costPriceNum = Number(product.costPrice);
                      const sellPrice1 = Number(product.sellPrice1);
                      const margin = costPriceNum > 0 ? ((sellPrice1 - costPriceNum) / costPriceNum) * 100 : 0;
                      updateItemField(idx, 'productId', product.id);
                      updateItemField(idx, 'code', product.code);
                      updateItemField(idx, 'name', product.name);
                      updateItemField(idx, 'unit', product.unit);
                      updateItemPrice(idx, costPriceNum);
                      updateItemSellPrice(idx, sellPrice1);
                      updateItemTaxPct(idx, product.taxRate ?? 0);
                      updateItemField(idx, 'lastPurchasePrice', costPriceNum);
                      updateItemField(idx, 'margin', Math.round(margin * 100) / 100);
                      updateItemField(idx, 'sellPrice2', Number(product.sellPrice2 ?? 0));
                      updateItemField(idx, 'sellPrice3', Number(product.sellPrice3 ?? 0));
                      updateItemField(idx, 'sellPrice4', Number(product.sellPrice4 ?? 0));
                      setTimeout(() => {
                        const el = document.getElementById(cellId(idx, 'purchasePrice'));
                        el?.focus();
                      }, 50);
                    }}
                  />
                </td>
                <td className="sticky left-[130px] z-10 overflow-hidden bg-background p-1"><span className="block truncate">{item.name}</span></td>
                <td className="sticky left-[310px] z-10 overflow-hidden bg-background p-1 border-r"><span className="block truncate">{item.unit}</span></td>
                <td className="p-1">
                  <EditableNumberCell
                    id={cellId(idx, 'purchasePrice')}
                    value={item.purchasePrice}
                    onBlur={(v) => handleCellBlur(v, idx, 'purchasePrice')}
                    onKeyDown={(e) => handleCellKeyDown(e, idx, 'purchasePrice')}
                  />
                </td>
                <td className="p-1">
                  <EditableNumberCell
                    id={cellId(idx, 'sellPrice')}
                    value={item.sellPrice}
                    onBlur={(v) => handleCellBlur(v, idx, 'sellPrice')}
                    onKeyDown={(e) => handleCellKeyDown(e, idx, 'sellPrice')}
                  />
                </td>
                <td className="p-1">
                  <EditableNumberCell
                    id={cellId(idx, 'disc1')}
                    value={item.disc1}
                    onBlur={(v) => handleCellBlur(v, idx, 'disc1')}
                    onKeyDown={(e) => handleCellKeyDown(e, idx, 'disc1')}
                  />
                </td>
                <td className="p-1">
                  <EditableNumberCell
                    id={cellId(idx, 'disc2')}
                    value={item.disc2}
                    onBlur={(v) => handleCellBlur(v, idx, 'disc2')}
                    onKeyDown={(e) => handleCellKeyDown(e, idx, 'disc2')}
                  />
                </td>
                <td className="p-1">
                  <EditableNumberCell
                    id={cellId(idx, 'disc3')}
                    value={item.disc3}
                    onBlur={(v) => handleCellBlur(v, idx, 'disc3')}
                    onKeyDown={(e) => handleCellKeyDown(e, idx, 'disc3')}
                  />
                </td>
                <td className="p-1">
                  <EditableNumberCell
                    id={cellId(idx, 'disc4')}
                    value={item.disc4}
                    onBlur={(v) => handleCellBlur(v, idx, 'disc4')}
                    onKeyDown={(e) => handleCellKeyDown(e, idx, 'disc4')}
                  />
                </td>
                <td className="p-1">
                  <EditableNumberCell
                    id={cellId(idx, 'taxPct')}
                    value={item.taxPct}
                    onBlur={(v) => handleCellBlur(v, idx, 'taxPct')}
                    onKeyDown={(e) => handleCellKeyDown(e, idx, 'taxPct')}
                  />
                </td>
                <td className="p-1">
                  <EditableNumberCell
                    id={cellId(idx, 'qty')}
                    value={item.qty}
                    onBlur={(v) => handleCellBlur(v, idx, 'qty')}
                    onKeyDown={(e) => handleCellKeyDown(e, idx, 'qty')}
                  />
                </td>
                <td className="p-1 text-right font-mono">{formatNumber(item.lineTotal)}</td>
                {showSellPrices && (
                  <>
                    <td className="p-1">
                      <EditableNumberCell
                        id={cellId(idx, 'sp1')}
                        value={item.sellPrice}
                        onBlur={(v) => handleSellPriceLevelBlur(v, idx, 1)}
                        onKeyDown={() => {}}
                      />
                    </td>
                    <td className="p-1">
                      <EditableNumberCell
                        id={cellId(idx, 'sp2')}
                        value={item.sellPrice2}
                        onBlur={(v) => handleSellPriceLevelBlur(v, idx, 2)}
                        onKeyDown={() => {}}
                      />
                    </td>
                    <td className="p-1">
                      <EditableNumberCell
                        id={cellId(idx, 'sp3')}
                        value={item.sellPrice3}
                        onBlur={(v) => handleSellPriceLevelBlur(v, idx, 3)}
                        onKeyDown={() => {}}
                      />
                    </td>
                    <td className="p-1">
                      <EditableNumberCell
                        id={cellId(idx, 'sp4')}
                        value={item.sellPrice4}
                        onBlur={(v) => handleSellPriceLevelBlur(v, idx, 4)}
                        onKeyDown={() => {}}
                      />
                    </td>
                    <td className="p-1">
                      <EditableNumberCell
                        id={cellId(idx, 'sp5')}
                        value={item.sellPrice5}
                        onBlur={(v) => handleSellPriceLevelBlur(v, idx, 5)}
                        onKeyDown={() => {}}
                      />
                    </td>
                  </>
                )}
                <td className="p-1">
                  <button
                    className="text-destructive hover:text-destructive/80"
                    onClick={() => removeItem(idx)}
                    aria-label="Hapus baris"
                    tabIndex={-1}
                  >
                    &times;
                  </button>
                </td>
              </tr>
            ))}

            {/* Empty row for new entry */}
            <tr className="border-b bg-muted/10">
              <td className="sticky left-0 z-10 overflow-hidden bg-background p-1 text-center text-muted-foreground">{items.length + 1}</td>
              <td className="p-1" colSpan={showSellPrices ? 18 : 13}>
                <ProductCodeInput
                  key={`new-row-${items.length}`}
                  id={cellId(items.length, 'code')}
                  value=""
                  placeholder="Kode Barang"
                  accessToken={accessToken || ''}
                  className="rounded border bg-background px-1"
                  excludeIds={addedProductIds}
                  onSelect={(product) => {
                    if (isProductInItems(product.id)) {
                      toast.error(`Barang "${product.code} - ${product.name}" sudah ada di daftar`);
                      return false;
                    }
                    const costPriceNum = Number(product.costPrice);
                    const sellPrice1 = Number(product.sellPrice1);
                    const margin = costPriceNum > 0 ? ((sellPrice1 - costPriceNum) / costPriceNum) * 100 : 0;
                    addItem({
                      productId: product.id,
                      code: product.code,
                      name: product.name,
                      unit: product.unit,
                      purchasePrice: costPriceNum,
                      sellPrice: sellPrice1,
                      taxPct: product.taxRate ?? 0,
                      lastPurchasePrice: costPriceNum,
                      margin: Math.round(margin * 100) / 100,
                      sellPrice2: Number(product.sellPrice2 ?? 0),
                      sellPrice3: Number(product.sellPrice3 ?? 0),
                      sellPrice4: Number(product.sellPrice4 ?? 0),
                    });
                    setTimeout(() => {
                      const newRowIdx = usePurchaseStore.getState().items.length - 1;
                      const el = document.getElementById(cellId(newRowIdx, 'purchasePrice'));
                      el?.focus();
                    }, 50);
                  }}
                />
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Footer */}
      <div className="flex items-center gap-4 bg-muted/40 px-4 py-2">
        <div className="flex items-center gap-2">
          <Checkbox
            id="show-sell-prices"
            checked={showSellPrices}
            onCheckedChange={(c) => setShowSellPrices(!!c)}
          />
          <Label htmlFor="show-sell-prices" className="cursor-pointer text-xs">
            Tampilkan Harga Jual 1/2/3/4/5
          </Label>
        </div>

        <div className="flex items-center gap-2">
          <Label className="text-xs">Catatan:</Label>
          <Input
            className="h-7 max-w-[200px] text-xs"
            placeholder="Catatan..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        {purchaseType === PurchaseType.KREDIT && (
          <>
            <div className="flex items-center gap-2">
              <Label className="text-xs">DP:</Label>
              <Input
                className="h-7 w-[120px] text-xs"
                type="number"
                value={downPayment || ''}
                onChange={(e) => setDownPayment(Number(e.target.value))}
              />
            </div>
            <div className="flex items-center gap-2">
              <Label className="text-xs">Jatuh Tempo:</Label>
              <Input
                className="h-7 w-[130px] px-2 py-0 text-xs"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </div>
          </>
        )}

      </div>

      {/* Camera Scanner */}
      <CameraScanner open={cameraOpen} onScan={handleCameraScan} onClose={closeCamera} />

      {/* Koreksi Dialog */}
      <Dialog open={koreksiDialogOpen} onOpenChange={setKoreksiDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Cari Pembelian (Koreksi)</DialogTitle>
          </DialogHeader>
          <div className="flex gap-2">
            <Input
              className="text-sm"
              placeholder="Cari nomor faktur..."
              value={koreksiSearch}
              onChange={(e) => setKoreksiSearch(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') handleKoreksiSearch(); }}
            />
            <Button size="sm" onClick={() => handleKoreksiSearch()} disabled={koreksiLoading}>
              {koreksiLoading ? 'Mencari...' : 'Cari'}
            </Button>
          </div>
          <div className="max-h-[300px] overflow-auto border rounded">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-muted">
                <tr className="border-b">
                  <th className="p-2 text-left">No. Faktur</th>
                  <th className="p-2 text-left">Tanggal</th>
                  <th className="p-2 text-left">Supplier</th>
                  <th className="p-2 text-right">Total</th>
                  <th className="p-2"></th>
                </tr>
              </thead>
              <tbody>
                {koreksiResults.map((p) => (
                  <tr key={p.id} className="border-b hover:bg-muted/50 cursor-pointer" onClick={() => handleKoreksiSelect(p)}>
                    <td className="p-2 font-mono">{p.invoiceNumber}</td>
                    <td className="p-2">{p.createdAt ? new Date(p.createdAt).toLocaleString('id-ID', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-'}</td>
                    <td className="p-2">{p.supplier?.name ?? '-'}</td>
                    <td className="p-2 text-right font-mono">{formatNumber(Number(p.totalAmount ?? 0))}</td>
                    <td className="p-2">
                      <Button size="sm" variant="ghost" onClick={() => handleKoreksiSelect(p)}>Pilih</Button>
                    </td>
                  </tr>
                ))}
                {koreksiResults.length === 0 && (
                  <tr>
                    <td colSpan={5} className="p-4 text-center text-muted-foreground">
                      {koreksiLoading ? 'Mencari...' : 'Tidak ada hasil. Cari nomor faktur di atas.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// Inline editable number cell component
function EditableNumberCell({
  id,
  value,
  onBlur,
  onKeyDown,
}: {
  id: string;
  value: number;
  onBlur: (value: string) => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [localValue, setLocalValue] = useState(String(value));
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!editing) {
      setLocalValue(String(value));
    }
  }, [value, editing]);

  if (!editing) {
    return (
      <span
        id={id}
        tabIndex={0}
        className="block min-h-[24px] w-full cursor-text text-right font-mono leading-6"
        onClick={() => {
          setEditing(true);
          setLocalValue(String(value));
          setTimeout(() => inputRef.current?.select(), 10);
        }}
        onFocus={() => {
          setEditing(true);
          setLocalValue(String(value));
          setTimeout(() => inputRef.current?.select(), 10);
        }}
      >
        {value ?? ''}
      </span>
    );
  }

  return (
    <input
      ref={inputRef}
      id={id}
      className="h-6 w-full rounded border bg-background px-1 text-right text-xs font-mono focus:outline-none focus:ring-1 focus:ring-ring"
      type="text"
      inputMode="decimal"
      value={localValue}
      onChange={(e) => setLocalValue(e.target.value)}
      onBlur={() => {
        setEditing(false);
        onBlur(localValue);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          setEditing(false);
          onBlur(localValue);
        }
        onKeyDown(e);
      }}
      autoFocus
    />
  );
}

// Inline product code input with debounced search dropdown
function ProductCodeInput({
  id,
  value,
  placeholder,
  autoFocus,
  onSelect,
  accessToken,
  className,
  excludeIds,
}: {
  id: string;
  value: string;
  placeholder?: string;
  autoFocus?: boolean;
  onSelect: (product: Product) => boolean | void;
  accessToken: string;
  className?: string;
  excludeIds?: Set<string>;
}) {
  const [query, setQuery] = useState(value);
  const [results, setResults] = useState<Product[]>([]);
  const [open, setOpen] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const dropRef = useRef<HTMLDivElement>(null);
  const container = useWindowContainer();

  // Sync external value changes
  useEffect(() => { setQuery(value); }, [value]);

  // Debounced search
  useEffect(() => {
    if (!query || query.length < 1) { setResults([]); return; }
    const t = setTimeout(async () => {
      try {
        const res = await productsService.getProducts(
          { page: 1, limit: 10, search: query },
          accessToken || undefined,
        );
        const filtered = excludeIds ? res.data.filter((p) => !excludeIds.has(p.id)) : res.data;
        setResults(filtered);
        setOpen(filtered.length > 0);
        setHighlightIdx(-1);
      } catch { setResults([]); }
    }, 300);
    return () => clearTimeout(t);
  }, [query, accessToken, excludeIds]);

  const handleSelect = (product: Product) => {
    setOpen(false);
    setResults([]);
    const result = onSelect(product);
    if (result === false) {
      // Rejected (duplicate/invalid) — clear input
      setQuery('');
    } else {
      setQuery(product.code);
    }
  };

  const handleKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightIdx((i) => Math.min(i + 1, results.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightIdx((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (highlightIdx >= 0 && results[highlightIdx]) {
        handleSelect(results[highlightIdx]);
      } else if (results.length === 1) {
        handleSelect(results[0]);
      } else if (query.trim()) {
        // Exact barcode lookup fallback
        productsService.lookupProduct(query.trim(), accessToken)
          .then((p) => { handleSelect(p); })
          .catch(() => { toast.error('Barang tidak ditemukan'); setQuery(''); });
      }
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  // Position dropdown relative to input
  const [pos, setPos] = useState({ top: 0, left: 0, width: 0 });
  useEffect(() => {
    if (!open || !inputRef.current) return;
    const rect = inputRef.current.getBoundingClientRect();
    const containerRect = container?.getBoundingClientRect() ?? { top: 0, left: 0 };
    setPos({
      top: rect.bottom - containerRect.top,
      left: rect.left - containerRect.left,
      width: Math.max(rect.width, 280),
    });
  }, [open, container]);

  // Click-outside closes dropdown
  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      const target = e.target as Node;
      if (inputRef.current?.contains(target)) return;
      if (dropRef.current?.contains(target)) return;
      setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  const dropdown = open && results.length > 0 && container ? createPortal(
    <div
      ref={dropRef}
      className="absolute z-50 max-h-[96px] overflow-y-auto rounded-md border bg-popover shadow-lg"
      style={{ top: pos.top, left: pos.left, width: pos.width }}
    >
      {results.map((p, i) => (
        <button
          key={p.id}
          type="button"
          className={cn(
            'flex w-full items-center gap-2 px-2 py-1.5 text-left text-xs hover:bg-accent',
            i === highlightIdx && 'bg-accent',
          )}
          onMouseDown={(e) => { e.preventDefault(); handleSelect(p); }}
        >
          <span className="w-[80px] shrink-0 font-mono">{p.code}</span>
          <span className="truncate">{p.name}</span>
          <span className="ml-auto shrink-0 text-muted-foreground">{p.unit}</span>
        </button>
      ))}
    </div>,
    container,
  ) : null;

  return (
    <>
      <input
        ref={inputRef}
        id={id}
        className={cn('h-6 w-full bg-transparent px-0 text-xs font-mono focus:outline-none focus:ring-1 focus:ring-ring focus:rounded focus:bg-background', className)}
        placeholder={placeholder}
        value={query}
        onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
        onKeyDown={handleKeyDown}
        autoFocus={autoFocus}
        autoComplete="off"
      />
      {dropdown}
    </>
  );
}
