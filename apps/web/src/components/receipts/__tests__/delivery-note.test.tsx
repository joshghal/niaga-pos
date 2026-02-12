import React from 'react';
import { screen } from '@testing-library/react';
import { renderWithProviders } from '@/test/helpers';
import { DeliveryNote } from '../delivery-note';

const deliveryData = {
  companyName: 'Toko Maju Jaya',
  companyAddress: 'Jl. Raya No. 123, Surabaya',
  invoiceNumber: 'FJ-2026-0001',
  saleDate: '2026-02-10',
  customerName: 'Budi Santoso',
  items: [
    { name: 'Indomie Goreng', qty: 10, unit: 'DUS' },
    { name: 'Aqua 600ml', qty: 5, unit: 'KRT' },
  ],
};

describe('DeliveryNote', () => {
  it('renders SURAT JALAN header', () => {
    renderWithProviders(<DeliveryNote {...deliveryData} />);
    expect(screen.getByText('SURAT JALAN')).toBeInTheDocument();
  });

  it('shows items WITHOUT prices', () => {
    renderWithProviders(<DeliveryNote {...deliveryData} />);
    expect(screen.getByText('Indomie Goreng')).toBeInTheDocument();
    expect(screen.getByText('Aqua 600ml')).toBeInTheDocument();
    expect(screen.getByText(/10 DUS/)).toBeInTheDocument();
    expect(screen.getByText(/5 KRT/)).toBeInTheDocument();
    // Should NOT contain any price-related text
    expect(screen.queryByText(/95\.000/)).not.toBeInTheDocument();
    expect(screen.queryByText(/48\.000/)).not.toBeInTheDocument();
  });

  it('shows sender and receiver signature lines', () => {
    renderWithProviders(<DeliveryNote {...deliveryData} />);
    expect(screen.getByText('Pengirim')).toBeInTheDocument();
    expect(screen.getByText('Penerima')).toBeInTheDocument();
  });
});
