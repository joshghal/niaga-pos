'use client';

import { CustomerCombo } from './customer-combo';
import { SalesmanCombo } from './salesman-combo';
import { PosDateSelector } from './pos-date';
import { PosKoreksiButton } from './pos-koreksi';

export function PosHeader() {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="flex items-center gap-3">
        <h1 className="text-xl font-bold">Penjualan</h1>
        <PosKoreksiButton />
      </div>
      <div className="flex items-center gap-3">
        <div className="w-[200px]" data-pos-customer>
          <CustomerCombo />
        </div>
        <div className="w-[200px]">
          <SalesmanCombo />
        </div>
        <PosDateSelector />
      </div>
    </div>
  );
}
