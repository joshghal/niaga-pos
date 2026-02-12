import React from 'react';
import { screen } from '@testing-library/react';
import { renderWithProviders } from '@/test/helpers';
import { ReturnReceipt } from '../return-receipt';

const returnData = {
  companyName: 'Toko Maju Jaya',
  companyAddress: 'Jl. Raya No. 123, Surabaya',
  returnNumber: 'RJ-2026-0001',
  returnDate: '2026-02-10',
  customerName: 'Budi Santoso',
  originalInvoiceNumber: 'FJ-2026-0001',
  items: [
    { name: 'Indomie Goreng', qty: 5, unit: 'DUS', sellPrice: 95000, lineTotal: 475000 },
  ],
  totalReturnValue: 475000,
  cashierName: 'Admin',
};

describe('ReturnReceipt', () => {
  it('renders return number and original invoice', () => {
    renderWithProviders(<ReturnReceipt {...returnData} />);
    expect(screen.getByText(/RJ-2026-0001/)).toBeInTheDocument();
    expect(screen.getByText(/FJ-2026-0001/)).toBeInTheDocument();
  });

  it('shows RETUR PENJUALAN header', () => {
    renderWithProviders(<ReturnReceipt {...returnData} />);
    expect(screen.getByText('RETUR PENJUALAN')).toBeInTheDocument();
  });

  it('shows total return value', () => {
    renderWithProviders(<ReturnReceipt {...returnData} />);
    expect(screen.getByText('TOTAL RETUR')).toBeInTheDocument();
    expect(screen.getAllByText('475.000')).toHaveLength(2); // item line total + total retur
  });

  it('shows reason if provided', () => {
    renderWithProviders(
      <ReturnReceipt {...returnData} reason="Barang rusak" />
    );
    expect(screen.getByText(/Alasan: Barang rusak/)).toBeInTheDocument();
  });
});
