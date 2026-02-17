'use client';

import { type ReactNode, useRef, useCallback } from 'react';
import { ArrowUp, ArrowDown, ArrowUpDown } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';

// ── Column definition ───────────────────────────────────────────────────────
export interface ColDef {
  key: string;
  label: string;
  width: number;
  frozen?: boolean;
  readOnly?: boolean;
  required?: boolean;
  type?: 'text' | 'number' | 'checkbox' | 'select' | 'date';
  sortable?: boolean;
}

export type RowData = Record<string, string | number | boolean>;

// ── Merge info for cells ────────────────────────────────────────────────────
export type CellMerge = { span: number } | 'hidden' | undefined;

// ── Props ───────────────────────────────────────────────────────────────────
export interface SpreadsheetGridProps {
  columns: ColDef[];
  rows: RowData[];
  selectedRowId: string | null;
  editingRowId: string | null;
  editBuffer: RowData | null;
  onSelectRow: (id: string) => void;
  onStartEdit: (id: string) => void;
  onUpdateBuffer: (key: string, value: string | number | boolean) => void;
  onSaveRow: () => void;
  onCancelEdit: () => void;
  onLoadMore?: () => void;
  loading?: boolean;
  hasMore?: boolean;
  renderCellOverride?: (row: RowData, col: ColDef, editing: boolean) => ReactNode | undefined;
  infoBar?: ReactNode;
  loadingMore?: boolean;
  sortKey?: string;
  sortOrder?: 'asc' | 'desc';
  onSort?: (key: string) => void;
  mergeCell?: (rowIndex: number, colKey: string) => CellMerge;
}

// ── Default cell renderer ───────────────────────────────────────────────────
function DefaultCell({
  col,
  value,
  editing,
  onUpdate,
  onSave,
  onCancel,
}: {
  col: ColDef;
  value: string | number | boolean;
  editing: boolean;
  onUpdate: (key: string, value: string | number | boolean) => void;
  onSave: () => void;
  onCancel: () => void;
}) {
  if (col.readOnly) {
    const display =
      col.type === 'number'
        ? Number(value || 0).toLocaleString('id-ID')
        : String(value || '');
    return (
      <span className="block truncate px-2 text-xs text-muted-foreground">
        {display}
      </span>
    );
  }

  if (!editing) {
    if (col.type === 'checkbox') {
      return (
        <div className="flex justify-center">
          <Checkbox checked={!!value} disabled className="pointer-events-none" />
        </div>
      );
    }
    if (col.type === 'number') {
      return (
        <span className="block truncate px-2 text-xs">
          {value !== '' && value !== undefined
            ? Number(value).toLocaleString('id-ID')
            : ''}
        </span>
      );
    }
    if (col.type === 'date') {
      const dateStr = String(value || '');
      const display = dateStr
        ? new Date(dateStr).toLocaleDateString('id-ID')
        : '';
      return <span className="block truncate px-2 text-xs">{display}</span>;
    }
    return (
      <span className="block truncate px-2 text-xs">
        {String(value || '')}
      </span>
    );
  }

  // ── Edit mode ──
  if (col.type === 'checkbox') {
    return (
      <div className="flex justify-center">
        <Checkbox
          checked={!!value}
          onCheckedChange={(checked) => onUpdate(col.key, !!checked)}
        />
      </div>
    );
  }

  if (col.type === 'date') {
    return (
      <input
        className="h-6 w-full border-0 bg-transparent px-2 text-xs outline-none"
        type="date"
        value={String(value ?? '')}
        onChange={(e) => onUpdate(col.key, e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') onSave();
          if (e.key === 'Escape') { e.stopPropagation(); onCancel(); }
        }}
      />
    );
  }

  return (
    <input
      className="h-6 w-full border-0 bg-transparent px-2 text-xs outline-none"
      type={col.type === 'number' ? 'number' : 'text'}
      value={String(value ?? '')}
      onChange={(e) => onUpdate(col.key, e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') onSave();
        if (e.key === 'Escape') { e.stopPropagation(); onCancel(); }
      }}
    />
  );
}

// ── Sort icon ───────────────────────────────────────────────────────────────
function SortIcon({ col, sortKey, sortOrder }: { col: ColDef; sortKey?: string; sortOrder?: string }) {
  if (!col.sortable) return null;
  return (
    <span className="ml-1 inline-flex">
      {sortKey === col.key ? (
        sortOrder === 'asc' ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />
      ) : (
        <ArrowUpDown className="h-3 w-3 opacity-30" />
      )}
    </span>
  );
}

// ── SpreadsheetGrid — single scroll container with sticky frozen columns ────
export function SpreadsheetGrid({
  columns,
  rows,
  selectedRowId,
  editingRowId,
  editBuffer,
  onSelectRow,
  onStartEdit,
  onUpdateBuffer,
  onSaveRow,
  onCancelEdit,
  onLoadMore,
  loading,
  hasMore,
  renderCellOverride,
  infoBar,
  loadingMore,
  sortKey,
  sortOrder,
  onSort,
  mergeCell,
}: SpreadsheetGridProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  const frozenCols = columns.filter((c) => c.frozen);
  const scrollCols = columns.filter((c) => !c.frozen);
  const frozenWidth = frozenCols.reduce((sum, c) => sum + c.width, 0);
  const totalWidth = columns.reduce((sum, c) => sum + c.width, 0);

  // Auto-scroll to bottom when adding a new row
  const lastEditingRef = useRef<string | null>(null);
  if (editingRowId === '__new__' && lastEditingRef.current !== '__new__') {
    // Use rAF to scroll after render
    requestAnimationFrame(() => {
      if (containerRef.current) {
        containerRef.current.scrollTop = containerRef.current.scrollHeight;
      }
    });
  }
  lastEditingRef.current = editingRowId;

  const renderCellValue = (row: RowData, col: ColDef) => {
    const rowId = row._id as string;
    const editing = editingRowId === rowId;
    const value = editing ? (editBuffer?.[col.key] ?? '') : row[col.key];

    if (renderCellOverride) {
      const override = renderCellOverride(row, col, editing);
      if (override !== undefined) return override;
    }

    return (
      <DefaultCell
        col={col}
        value={value as string | number | boolean}
        editing={editing}
        onUpdate={onUpdateBuffer}
        onSave={onSaveRow}
        onCancel={onCancelEdit}
      />
    );
  };

  // Row state helpers
  const rowBgClass = (rowId: string) => {
    const editing = editingRowId === rowId;
    const selected = selectedRowId === rowId;
    return editing ? 'bg-card' : selected ? 'bg-accent' : 'hover:bg-accent/50';
  };

  // Read-only cells get solid slightly darker bg
  const cellBg = (col: ColDef, rowId: string) => {
    const editing = editingRowId === rowId;
    const selected = selectedRowId === rowId;
    if (selected) return 'bg-accent';
    if (editing) return col.readOnly ? 'bg-accent' : 'bg-card';
    return col.readOnly ? 'bg-accent' : '';
  };

  const borderB = (rowIndex: number) => {
    if (!mergeCell) return 'border-b';
    if (rowIndex >= rows.length - 1) return 'border-b';
    const nextHidden = columns.some((col) => mergeCell(rowIndex + 1, col.key) === 'hidden');
    return nextHidden ? '' : 'border-b';
  };

  const handleScroll = useCallback(
    (e: React.UIEvent<HTMLDivElement>) => {
      if (onLoadMore && hasMore && !loading) {
        const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
        if (scrollHeight - scrollTop - clientHeight < 100) {
          onLoadMore();
        }
      }
    },
    [onLoadMore, hasMore, loading],
  );

  return (
    <div className="flex flex-col flex-1 overflow-hidden">
      {/* Single scrollable container — both axes */}
      <div
        ref={containerRef}
        className="flex-1 overflow-auto rounded-md border bg-card"
        onScroll={handleScroll}
      >
        <div style={{ minWidth: totalWidth }}>
          {/* ═══ Header row — sticky top ═══ */}
          <div
            className="flex border-b bg-muted"
            style={{ position: 'sticky', top: 0, zIndex: 20 }}
          >
            {/* Frozen header cells — sticky left + top */}
            {frozenCols.length > 0 && (
              <div
                className="flex shrink-0 bg-muted"
                style={{ position: 'sticky', left: 0, zIndex: 30 }}
              >
                {frozenCols.map((col) => (
                  <div
                    key={col.key}
                    className={`flex items-center overflow-hidden border-r px-2 py-1 text-xs font-semibold shrink-0 text-muted-foreground ${
                      col.sortable && onSort ? 'cursor-pointer select-none' : ''
                    }`}
                    style={{ width: col.width, minWidth: col.width }}
                    onClick={() => col.sortable && onSort?.(col.key)}
                  >
                    {col.label}
                    {col.required && <span className="text-destructive ml-0.5">*</span>}
                    {onSort && <SortIcon col={col} sortKey={sortKey} sortOrder={sortOrder} />}
                  </div>
                ))}
              </div>
            )}
            {/* Scrollable header cells */}
            {scrollCols.map((col) => (
              <div
                key={col.key}
                className={`flex items-center overflow-hidden border-r px-2 py-1 text-xs font-semibold shrink-0 text-muted-foreground ${
                  col.sortable && onSort ? 'cursor-pointer select-none' : ''
                }`}
                style={{ width: col.width, minWidth: col.width }}
                onClick={() => col.sortable && onSort?.(col.key)}
              >
                {col.label}
                {col.required && <span className="text-destructive ml-0.5">*</span>}
                {onSort && <SortIcon col={col} sortKey={sortKey} sortOrder={sortOrder} />}
              </div>
            ))}
          </div>

          {/* ═══ Data rows ═══ */}
          {rows.map((row, rowIndex) => {
            const rowId = row._id as string;
            return (
              <div
                key={rowId}
                className={`flex ${borderB(rowIndex)} cursor-pointer transition-colors ${rowBgClass(rowId)}`}
                style={{ height: 28 }}
                onClick={() => !editingRowId && onSelectRow(rowId)}
                onDoubleClick={() => !editingRowId && onStartEdit(rowId)}
              >
                {/* Frozen cells — sticky left */}
                {frozenCols.length > 0 && (
                  <div
                    className="flex shrink-0"
                    style={{ position: 'sticky', left: 0, zIndex: 10 }}
                  >
                    {frozenCols.map((col) => {
                      const merge = mergeCell?.(rowIndex, col.key);
                      const bg = cellBg(col, rowId);
                      // Frozen cells need opaque bg to cover scroll content behind them
                      const frozenBg = bg || (editingRowId === rowId ? 'bg-card' : selectedRowId === rowId ? 'bg-accent' : 'bg-card');

                      if (merge === 'hidden') {
                        return (
                          <div
                            key={col.key}
                            className={`flex items-center overflow-hidden border-r shrink-0 ${frozenBg}`}
                            style={{ width: col.width, minWidth: col.width }}
                          />
                        );
                      }

                      return (
                        <div
                          key={col.key}
                          className={`flex items-center overflow-hidden border-r shrink-0 ${frozenBg}`}
                          style={{ width: col.width, minWidth: col.width }}
                        >
                          {renderCellValue(row, col)}
                        </div>
                      );
                    })}
                  </div>
                )}
                {/* Scrollable cells */}
                {scrollCols.map((col) => {
                  const merge = mergeCell?.(rowIndex, col.key);
                  const bg = cellBg(col, rowId);

                  if (merge === 'hidden') {
                    return (
                      <div
                        key={col.key}
                        className={`flex items-center overflow-hidden border-r shrink-0 ${bg}`}
                        style={{ width: col.width, minWidth: col.width }}
                      />
                    );
                  }

                  return (
                    <div
                      key={col.key}
                      className={`flex items-center overflow-hidden border-r shrink-0 ${bg}`}
                      style={{ width: col.width, minWidth: col.width }}
                    >
                      {renderCellValue(row, col)}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>

      {/* Info bar */}
      {(infoBar || loadingMore) && (
        <div className="flex items-center justify-between text-xs text-muted-foreground mt-1">
          {infoBar}
          {loadingMore && <span>Memuat...</span>}
        </div>
      )}
    </div>
  );
}
