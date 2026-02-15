'use client';

import { useCallback, useRef } from 'react';
import { usePosStore } from '@/hooks/use-pos-store';
import { useAuthStore } from '@/hooks/use-auth';
import { salesmanService } from '@/services/salesman.service';
import { ComboboxSearch } from '@/components/shared/combobox-search';

export function SalesmanCombo() {
  const salesmanId = usePosStore((s) => s.salesmanId);
  const setSalesmanId = usePosStore((s) => s.setSalesmanId);
  const setSalesmanName = usePosStore((s) => s.setSalesmanName);
  const accessToken = useAuthStore((s) => s.accessToken);
  const optionsRef = useRef<Array<{ value: string; label: string; name: string }>>([]);

  const fetchSalesmen = useCallback(async (search: string) => {
    try {
      const res = await salesmanService.getSalesman({ search, limit: 20 }, accessToken || '');
      const opts = (res?.data ?? []).map((s) => ({
        value: s.id,
        label: `${s.code} - ${s.name}`,
        name: s.name,
      }));
      optionsRef.current = opts;
      return opts;
    } catch {
      return [];
    }
  }, [accessToken]);

  const handleChange = (value: string) => {
    setSalesmanId(value);
    const found = optionsRef.current.find((o) => o.value === value);
    setSalesmanName(found?.name || '');
  };

  return (
    <ComboboxSearch
      placeholder="Pilih Salesman"
      fetchFn={fetchSalesmen}
      onChange={handleChange}
      value={salesmanId || undefined}
    />
  );
}
