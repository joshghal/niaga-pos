'use client';

import { useEffect, useCallback, useMemo } from 'react';
import { Plus, Pencil, Save, Trash2, X, Printer, FileSpreadsheet } from 'lucide-react';
import { Separator } from '@/components/ui/separator';
import { cn } from '@/lib/utils';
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

export function ToolbarButton({
  icon: Icon,
  label,
  hotkey,
  onClick,
  disabled,
  active,
  destructive,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  hotkey: string;
  onClick?: () => void;
  disabled?: boolean;
  active?: boolean;
  destructive?: boolean;
}) {
  return (
    <button
      className={cn(
        'flex flex-col items-center gap-0.5 rounded px-2.5 py-1 text-[10px] transition-colors',
        'hover:bg-accent disabled:opacity-40 disabled:pointer-events-none',
        active && 'bg-primary/10 text-primary',
        destructive && !disabled && 'text-destructive',
      )}
      onClick={onClick}
      disabled={disabled}
    >
      <Icon className="h-4 w-4" />
      <span>{label} <kbd className="opacity-50">{hotkey}</kbd></span>
    </button>
  );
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
    [mode, isEditing, loading, onAdd, onEdit, onSave, onDelete, onCancel, onPrint, onExport, canEdit, canDelete, hk, isWindowActive],
  );

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  return (
    <div className="flex items-center gap-0.5 -mx-3 -mt-3 border-b bg-muted/40 px-3 py-1.5">
      {onAdd && (
        <ToolbarButton icon={Plus} label="Tambah" hotkey={hk.add} onClick={onAdd} disabled={isEditing || loading} />
      )}
      {onEdit && (
        <ToolbarButton icon={Pencil} label="Ubah" hotkey={hk.edit} onClick={onEdit} disabled={isEditing || !canEdit || loading} />
      )}

      <Separator orientation="vertical" className="mx-1 h-8" />

      {onSave && (
        <ToolbarButton icon={Save} label={loading ? 'Simpan...' : 'Simpan'} hotkey={hk.save} onClick={onSave} disabled={!isEditing || loading} active={isEditing} />
      )}
      {onDelete && (
        <ToolbarButton icon={Trash2} label="Hapus" hotkey={hk.delete} onClick={onDelete} disabled={isEditing || !canDelete || loading} destructive />
      )}
      {onCancel && (
        <ToolbarButton icon={X} label="Batal" hotkey={hk.cancel} onClick={onCancel} disabled={!isEditing || loading} />
      )}

      <Separator orientation="vertical" className="mx-1 h-8" />

      {onPrint && (
        <ToolbarButton icon={Printer} label="Cetak" hotkey={hk.print} onClick={onPrint} disabled={isEditing || loading} />
      )}
      {onExport && (
        <ToolbarButton icon={FileSpreadsheet} label="Export" hotkey={hk.export} onClick={onExport} disabled={isEditing || loading} />
      )}

      {extraButtons && (
        <>
          <Separator orientation="vertical" className="mx-1 h-8" />
          {extraButtons}
        </>
      )}
    </div>
  );
}
