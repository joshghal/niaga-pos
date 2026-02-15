'use client';

import { useCallback } from 'react';
import { usePosStore } from '@/hooks/use-pos-store';
import { useAuthStore } from '@/hooks/use-auth';
import { customersService } from '@/services/customers.service';
import { ComboboxSearch } from '@/components/shared/combobox-search';

export function CustomerCombo() {
  const customerId = usePosStore((s) => s.customerId);
  const setCustomerId = usePosStore((s) => s.setCustomerId);
  const accessToken = useAuthStore((s) => s.accessToken);

  const fetchCustomers = useCallback(async (search: string) => {
    try {
      const res = await customersService.getCustomers({ search, limit: 20 }, accessToken || '');
      return (res?.data ?? []).map((c) => ({
        value: c.id,
        label: `${c.code} - ${c.name}`,
      }));
    } catch {
      return [];
    }
  }, [accessToken]);

  return (
    <ComboboxSearch
      placeholder="Pilih Pelanggan"
      fetchFn={fetchCustomers}
      onChange={setCustomerId}
      value={customerId || undefined}
    />
  );
}
