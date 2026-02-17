'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useAuthStore } from '@/hooks/use-auth';
import { settingsService, type AppSetting, type SettingsByCategory } from '@/services/settings.service';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { SavingOverlay } from '@/components/shared/saving-overlay';

export default function SettingsPage() {
  const accessToken = useAuthStore((s) => s.accessToken);
  const [settings, setSettings] = useState<SettingsByCategory>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!accessToken) return;
    settingsService
      .getAllSettings(accessToken)
      .then(setSettings)
      .catch(() => toast.error('Gagal memuat pengaturan'))
      .finally(() => setLoading(false));
  }, [accessToken]);

  const handleChange = (category: string, index: number, value: string) => {
    setSettings((prev) => {
      const updated = { ...prev };
      updated[category] = [...updated[category]];
      updated[category][index] = { ...updated[category][index], value };
      return updated;
    });
  };

  const isBooleanValue = (value: string) => {
    return value === 'true' || value === 'false';
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const allSettings: Array<{ key: string; value: string }> = [];
      for (const category of Object.keys(settings)) {
        for (const setting of settings[category]) {
          allSettings.push({ key: setting.key, value: setting.value });
        }
      }
      await settingsService.updateSettings(allSettings, accessToken || '');
      toast.success('Pengaturan berhasil disimpan');
    } catch {
      toast.error('Gagal menyimpan pengaturan');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="p-4 text-muted-foreground">Memuat pengaturan...</div>;
  }

  const categories = Object.keys(settings);

  return (
    <div className="relative flex h-full flex-col gap-4">
      {saving && <SavingOverlay message="Menyimpan pengaturan..." />}
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">Pengaturan</h1>
        <Button onClick={handleSave} disabled={saving} aria-label="Simpan">
          {saving ? 'Menyimpan...' : 'Simpan'}
        </Button>
      </div>

      {categories.length === 0 ? (
        <p className="text-muted-foreground">Belum ada pengaturan</p>
      ) : (
        categories.map((category) => (
          <div key={category} className="space-y-2">
            <h2 className="text-sm font-semibold uppercase text-muted-foreground">
              {category}
            </h2>
            <div className="rounded-md border">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/50">
                    <th className="p-2 text-left">Key</th>
                    <th className="p-2 text-left">Value</th>
                  </tr>
                </thead>
                <tbody>
                  {settings[category].map((setting, idx) => (
                    <tr key={setting.key} className="border-b">
                      <td className="p-2 font-mono text-xs">{setting.key}</td>
                      <td className="p-2">
                        {isBooleanValue(setting.value) ? (
                          <Switch
                            checked={setting.value === 'true'}
                            onCheckedChange={(checked) => handleChange(category, idx, checked ? 'true' : 'false')}
                            aria-label={setting.key}
                          />
                        ) : (
                          <Input
                            value={setting.value}
                            onChange={(e) => handleChange(category, idx, e.target.value)}
                            className="h-8"
                            aria-label={setting.key}
                          />
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))
      )}
    </div>
  );
}
