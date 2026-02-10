'use client';

import { useAuthStore } from '@/hooks/use-auth';
import { usePosStore } from '@/hooks/use-pos-store';
import { UserRole } from '@kompres/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export function PosDateSelector() {
  const user = useAuthStore((s) => s.user);
  const saleDate = usePosStore((s) => s.saleDate);
  const setSaleDate = usePosStore((s) => s.setSaleDate);

  const isAdmin = user?.role === UserRole.SUPER_ADMIN || user?.role === UserRole.ADMIN;

  const formattedDate = new Date(saleDate + 'T00:00:00').toLocaleDateString('id-ID', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  if (!isAdmin) {
    return <span>{formattedDate}</span>;
  }

  return (
    <div className="flex items-center gap-2">
      <span>{formattedDate}</span>
      <div className="relative">
        <Input
          type="date"
          value={saleDate}
          onChange={(e) => setSaleDate(e.target.value)}
          className="sr-only absolute"
          id="pos-date-input"
        />
        <Button
          variant="outline"
          size="sm"
          aria-label="Pilih tanggal"
          onClick={() => (document.getElementById('pos-date-input') as any)?.showPicker?.()}
        >
          Ubah
        </Button>
      </div>
    </div>
  );
}
