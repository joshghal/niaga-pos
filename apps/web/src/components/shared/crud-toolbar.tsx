'use client';

import { useEffect, useCallback } from 'react';
import { Plus, Pencil, Save, Trash2, X, Printer, FileSpreadsheet, LogOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';

export type FormMode = 'view' | 'add' | 'edit';

interface CRUDToolbarProps {
  mode: FormMode;
  onAdd?: () => void;       // F2 - Tambah
  onEdit?: () => void;      // F3 - Ubah
  onSave?: () => void;      // F4 - Simpan
  onDelete?: () => void;    // F5 - Hapus
  onCancel?: () => void;    // F6 - Batal
  onPrint?: () => void;     // F7 - Cetak
  onExport?: () => void;    // F8 - Export
  loading?: boolean;
  canEdit?: boolean;       // Whether a row is selected for edit
  canDelete?: boolean;     // Whether a row is selected for delete
  extraButtons?: React.ReactNode;
}

export function CRUDToolbar({
  mode,
  onAdd,
  onEdit,
  onSave,
  onDelete,
  onCancel,
  onPrint,
  onExport,
  loading,
  canEdit = true,
  canDelete = true,
  extraButtons,
}: CRUDToolbarProps) {
  const isEditing = mode === 'add' || mode === 'edit';

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      // Allow F-keys even when focus is in input fields
      if (e.key === 'F2' && !isEditing && onAdd) {
        e.preventDefault();
        onAdd();
      } else if (e.key === 'F3' && !isEditing && onEdit && canEdit) {
        e.preventDefault();
        onEdit();
      } else if (e.key === 'F4' && isEditing && onSave && !loading) {
        e.preventDefault();
        onSave();
      } else if (e.key === 'F5' && !isEditing && onDelete && canDelete) {
        e.preventDefault();
        onDelete();
      } else if (e.key === 'F6' && isEditing && onCancel) {
        e.preventDefault();
        onCancel();
      } else if (e.key === 'F7' && !isEditing && onPrint) {
        e.preventDefault();
        onPrint();
      } else if (e.key === 'F8' && !isEditing && onExport) {
        e.preventDefault();
        onExport();
      } else if (e.key === 'Escape' && isEditing && onCancel) {
        e.preventDefault();
        onCancel();
      }
    },
    [mode, isEditing, loading, onAdd, onEdit, onSave, onDelete, onCancel, onPrint, onExport, canEdit, canDelete],
  );

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  return (
    <div className="flex items-center gap-1 rounded-md border bg-muted/30 px-2 py-1.5">
      {/* View mode buttons */}
      {onAdd && (
        <Button
          variant={isEditing ? 'ghost' : 'outline'}
          size="sm"
          onClick={onAdd}
          disabled={isEditing || loading}
          className="gap-1.5 text-xs"
        >
          <Plus className="h-3.5 w-3.5" />
          Tambah
          <kbd className="ml-1 text-[10px] text-muted-foreground">F2</kbd>
        </Button>
      )}
      {onEdit && (
        <Button
          variant={isEditing ? 'ghost' : 'outline'}
          size="sm"
          onClick={onEdit}
          disabled={isEditing || !canEdit || loading}
          className="gap-1.5 text-xs"
        >
          <Pencil className="h-3.5 w-3.5" />
          Ubah
          <kbd className="ml-1 text-[10px] text-muted-foreground">F3</kbd>
        </Button>
      )}

      <Separator orientation="vertical" className="mx-1 h-6" />

      {/* Edit mode buttons */}
      {onSave && (
        <Button
          variant={isEditing ? 'default' : 'ghost'}
          size="sm"
          onClick={onSave}
          disabled={!isEditing || loading}
          className="gap-1.5 text-xs"
        >
          <Save className="h-3.5 w-3.5" />
          {loading ? 'Menyimpan...' : 'Simpan'}
          <kbd className="ml-1 text-[10px] text-muted-foreground">F4</kbd>
        </Button>
      )}
      {onDelete && (
        <Button
          variant={isEditing ? 'ghost' : 'outline'}
          size="sm"
          onClick={onDelete}
          disabled={isEditing || !canDelete || loading}
          className="gap-1.5 text-xs text-destructive hover:text-destructive"
        >
          <Trash2 className="h-3.5 w-3.5" />
          Hapus
          <kbd className="ml-1 text-[10px] text-muted-foreground">F5</kbd>
        </Button>
      )}
      {onCancel && (
        <Button
          variant={isEditing ? 'outline' : 'ghost'}
          size="sm"
          onClick={onCancel}
          disabled={!isEditing || loading}
          className="gap-1.5 text-xs"
        >
          <X className="h-3.5 w-3.5" />
          Batal
          <kbd className="ml-1 text-[10px] text-muted-foreground">F6</kbd>
        </Button>
      )}

      <Separator orientation="vertical" className="mx-1 h-6" />

      {/* Action buttons */}
      {onPrint && (
        <Button
          variant="outline"
          size="sm"
          onClick={onPrint}
          disabled={isEditing || loading}
          className="gap-1.5 text-xs"
        >
          <Printer className="h-3.5 w-3.5" />
          Cetak
          <kbd className="ml-1 text-[10px] text-muted-foreground">F7</kbd>
        </Button>
      )}
      {onExport && (
        <Button
          variant="outline"
          size="sm"
          onClick={onExport}
          disabled={isEditing || loading}
          className="gap-1.5 text-xs"
        >
          <FileSpreadsheet className="h-3.5 w-3.5" />
          Export
          <kbd className="ml-1 text-[10px] text-muted-foreground">F8</kbd>
        </Button>
      )}

      {extraButtons && (
        <>
          <Separator orientation="vertical" className="mx-1 h-6" />
          {extraButtons}
        </>
      )}
    </div>
  );
}
