'use client';

import { useState, useEffect, useCallback } from 'react';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { DEFAULT_HOTKEY_MAP, getHotkeyMap, saveHotkeyMap } from '@/lib/hotkey-config';

const ACTION_LABELS: Record<string, string> = {
  add: 'Tambah',
  edit: 'Ubah',
  save: 'Simpan',
  delete: 'Hapus',
  cancel: 'Batal',
  print: 'Cetak',
  export: 'Export',
  close: 'Tutup',
};

export default function HotkeysPage() {
  const [hotkeyMap, setHotkeyMap] = useState<Record<string, string>>({});
  const [capturingAction, setCapturingAction] = useState<string | null>(null);

  useEffect(() => {
    setHotkeyMap(getHotkeyMap());
  }, []);

  const handleKeyCapture = useCallback(
    (e: KeyboardEvent) => {
      if (!capturingAction) return;
      e.preventDefault();
      e.stopPropagation();

      const key = e.key === ' ' ? 'Space' : e.key;

      // Check for conflicts with other bindings
      const conflictAction = Object.entries(hotkeyMap).find(
        ([action, bound]) => action !== capturingAction && bound === key,
      );

      if (conflictAction) {
        const conflictLabel = ACTION_LABELS[conflictAction[0]] || conflictAction[0];
        toast.error(`Tombol "${key}" sudah digunakan untuk aksi "${conflictLabel}"`);
        setCapturingAction(null);
        return;
      }

      const updated = { ...hotkeyMap, [capturingAction]: key };
      setHotkeyMap(updated);
      saveHotkeyMap(updated);
      setCapturingAction(null);
      toast.success(`Hotkey "${ACTION_LABELS[capturingAction]}" diubah ke ${key}`);
    },
    [capturingAction, hotkeyMap],
  );

  useEffect(() => {
    if (!capturingAction) return;
    window.addEventListener('keydown', handleKeyCapture, true);
    return () => window.removeEventListener('keydown', handleKeyCapture, true);
  }, [capturingAction, handleKeyCapture]);

  const handleReset = () => {
    const defaults = { ...DEFAULT_HOTKEY_MAP };
    setHotkeyMap(defaults);
    saveHotkeyMap(defaults);
    toast.success('Hotkey direset ke default');
  };

  const actions = Object.keys(ACTION_LABELS);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Pengaturan Hotkey</h1>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Daftar Hotkey</CardTitle>
        </CardHeader>
        <CardContent>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b">
                <th className="text-left pb-2 font-medium">Aksi</th>
                <th className="text-left pb-2 font-medium">Tombol Saat Ini</th>
                <th className="text-right pb-2 font-medium">Ubah</th>
              </tr>
            </thead>
            <tbody>
              {actions.map((action) => (
                <tr key={action} className="border-b last:border-b-0">
                  <td className="py-3">{ACTION_LABELS[action]}</td>
                  <td className="py-3">
                    {capturingAction === action ? (
                      <span className="text-muted-foreground italic">
                        Tekan tombol...
                      </span>
                    ) : (
                      <kbd className="rounded border bg-muted px-2 py-1 font-mono text-xs">
                        {hotkeyMap[action] || '-'}
                      </kbd>
                    )}
                  </td>
                  <td className="py-3 text-right">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setCapturingAction(
                          capturingAction === action ? null : action,
                        )
                      }
                    >
                      {capturingAction === action ? 'Batal' : 'Ubah'}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="mt-6 flex justify-end">
            <Button variant="outline" onClick={handleReset}>
              Reset ke Default
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
