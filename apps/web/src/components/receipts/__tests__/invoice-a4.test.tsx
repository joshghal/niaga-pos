import React from 'react';
import { screen } from '@testing-library/react';
import { renderWithProviders } from '@/test/helpers';
import { InvoiceA4 } from '../invoice-a4';

const invoiceData = {
  companyName: 'Toko Maju Jaya',
  companyAddress: 'Jl. Raya No. 123, Surabaya',
  companyPhone: '031-1234567',
  invoiceNumber: 'INV-20260210-001',
  saleDate: '2026-02-10',
  customerName: 'Budi Santoso',
  customerAddress: 'Jl. Mawar No. 5',
  items: [
    {
      name: 'Indomie Goreng', qty: 10, unit: 'DUS',
      sellPrice: 95000, discount: 5, lineTotal: 902500,
    },
    {
      name: 'Aqua 600ml', qty: 5, unit: 'KRT',
      sellPrice: 48000, discount: 0, lineTotal: 240000,
    },
  ],
  subtotal: 1142500,
  taxTotal: 125675,
  grandTotal: 1268175,
  salesmanName: 'Andi',
};

describe('InvoiceA4', () => {
  it('renders company letterhead', () => {
    renderWithProviders(<InvoiceA4 {...invoiceData} />);
    expect(screen.getByText('Toko Maju Jaya')).toBeInTheDocument();
    expect(screen.getByText(/031-1234567/)).toBeInTheDocument();
  });

  it('renders full item details with discounts', () => {
    renderWithProviders(<InvoiceA4 {...invoiceData} />);
    expect(screen.getByText('Indomie Goreng')).toBeInTheDocument();
    expect(screen.getByText('Aqua 600ml')).toBeInTheDocument();
    // Discount column
    expect(screen.getByText('5%')).toBeInTheDocument();
  });

  it('renders signature lines', () => {
    renderWithProviders(<InvoiceA4 {...invoiceData} />);
    expect(screen.getByText(/hormat kami/i)).toBeInTheDocument();
    expect(screen.getByText(/penerima/i)).toBeInTheDocument();
  });

  it('renders grand total in terbilang', () => {
    renderWithProviders(<InvoiceA4 {...invoiceData} />);
    expect(screen.getByText(/satu juta/i)).toBeInTheDocument();
  });
});
