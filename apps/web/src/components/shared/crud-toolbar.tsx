'use client';

import { useEffect, useCallback, useMemo } from 'react';
import { Plus, Pencil, Save, Trash2, X, Printer, FileSpreadsheet } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { getHotkeyMap } from '@/lib/hotkey-config';
import { useWindowActive } from '@/components/window-manager/window-context';

export type FormMode = 'view' | 'add' | 'edit';

interface CRUDToolbarProps {
  mode: FormMode;
  onAdd?: () => void;
  onEdit?: () => void;
  onSave?: () => void;
  onDelete?: () => void;
  onCancel?: () => void;
  onPrint?: () => void;
  onExport?: () => void;
  loading?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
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
  const hk = useMemo(() => getHotkeyMap(), []);
  const isWindowActive = useWindowActive();

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (!isWindowActive) return;
      if (e.key === hk.add && !isEditing && onAdd) {
        e.preventDefault();
        onAdd();
      } else if (e.key === hk.edit && !isEditing && onEdit && canEdit) {
        e.preventDefault();
        onEdit();
      } else if (e.key === hk.save && isEditing && onSave && !loading) {
        e.preventDefault();
        onSave();
      } else if (e.key === hk.delete && !isEditing && onDelete && canDelete) {
        e.preventDefault();
        onDelete();
      } else if (e.key === hk.cancel && isEditing && onCancel) {
        e.preventDefault();
        onCancel();
      } else if (e.key === hk.print && !isEditing && onPrint) {
        e.preventDefault();
        onPrint();
      } else if (e.key === hk.export && !isEditing && onExport) {
        e.preventDefault();
        onExport();
      } else if (e.key === 'Escape' && isEditing && onCancel) {
        e.preventDefault();
        onCancel();
      }
    },
    [mode, isEditing, loading, onAdd, onEdit, onSave, onDelete, onCancel, onPrint, onExport, canEdit, canDelete, hk],
  );

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  return (
    <div className="flex items-center gap-1 rounded-md border bg-muted/30 px-2 py-1.5">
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
          <kbd className="ml-1 text-[10px] opacity-60">{hk.add}</kbd>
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
          <kbd className="ml-1 text-[10px] opacity-60">{hk.edit}</kbd>
        </Button>
      )}

      <Separator orientation="vertical" className="mx-1 h-6" />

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
          <kbd className="ml-1 text-[10px] opacity-60">{hk.save}</kbd>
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
          <kbd className="ml-1 text-[10px] opacity-60">{hk.delete}</kbd>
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
          <kbd className="ml-1 text-[10px] opacity-60">{hk.cancel}</kbd>
        </Button>
      )}

      <Separator orientation="vertical" className="mx-1 h-6" />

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
          <kbd className="ml-1 text-[10px] opacity-60">{hk.print}</kbd>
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
          <kbd className="ml-1 text-[10px] opacity-60">{hk.export}</kbd>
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
