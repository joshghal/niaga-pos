import React from 'react';
import { screen } from '@testing-library/react';
import { renderWithProviders } from '@/test/helpers';
import { ThermalReceipt } from '../thermal-receipt';

const saleData = {
  companyName: 'Toko Maju Jaya',
  companyAddress: 'Jl. Raya No. 123, Surabaya',
  invoiceNumber: 'INV-20260210-001',
  saleDate: '2026-02-10',
  customerName: 'Budi Santoso',
  items: [
    { name: 'Indomie Goreng', qty: 10, unit: 'DUS', sellPrice: 95000, lineTotal: 950000 },
    { name: 'Aqua 600ml', qty: 5, unit: 'KRT', sellPrice: 48000, lineTotal: 240000 },
  ],
  subtotal: 1190000,
  taxTotal: 130900,
  grandTotal: 1320900,
  paidAmount: 1350000,
  change: 29100,
  cashierName: 'Admin',
};

describe('ThermalReceipt', () => {
  it('renders company name from settings', () => {
    renderWithProviders(<ThermalReceipt {...saleData} />);
    expect(screen.getByText('Toko Maju Jaya')).toBeInTheDocument();
  });

  it('renders company address from settings', () => {
    renderWithProviders(<ThermalReceipt {...saleData} />);
    expect(screen.getByText(/Jl\. Raya No\. 123/)).toBeInTheDocument();
  });

  it('renders invoice number and date', () => {
    renderWithProviders(<ThermalReceipt {...saleData} />);
    expect(screen.getByText(/INV-20260210-001/)).toBeInTheDocument();
    expect(screen.getByText(/10\/02\/2026/)).toBeInTheDocument();
  });

  it('renders customer name', () => {
    renderWithProviders(<ThermalReceipt {...saleData} />);
    expect(screen.getByText(/Budi Santoso/)).toBeInTheDocument();
  });

  it('renders items with Nama, Qty, Harga, Total', () => {
    renderWithProviders(<ThermalReceipt {...saleData} />);
    expect(screen.getByText('Indomie Goreng')).toBeInTheDocument();
    expect(screen.getByText('Aqua 600ml')).toBeInTheDocument();
    // Qty x Price lines
    expect(screen.getByText(/10 DUS x 95\.000/)).toBeInTheDocument();
    expect(screen.getByText(/5 KRT x 48\.000/)).toBeInTheDocument();
  });

  it('renders terbilang line for grand total', () => {
    renderWithProviders(<ThermalReceipt {...saleData} />);
    // terbilang(1320900) should produce Indonesian text
    expect(screen.getByText(/satu juta/i)).toBeInTheDocument();
  });

  it('receipt width is 302px (80mm)', () => {
    const { container } = renderWithProviders(<ThermalReceipt {...saleData} />);
    const receipt = container.querySelector('[data-receipt]');
    expect(receipt).toHaveStyle({ width: '302px' });
  });

  it('renders salesman name when provided', () => {
    renderWithProviders(
      <ThermalReceipt
        companyName="Test Co"
        companyAddress="Addr"
        invoiceNumber="INV-001"
        saleDate="2026-01-01"
        customerName="Toko ABC"
        salesmanName="BUDI"
        items={[]}
        subtotal={0}
        taxTotal={0}
        grandTotal={0}
      />
    );
    expect(screen.getByText(/Sales: BUDI/)).toBeInTheDocument();
  });

  it('renders payment type when provided', () => {
    renderWithProviders(
      <ThermalReceipt
        companyName="Test Co"
        companyAddress="Addr"
        invoiceNumber="INV-001"
        saleDate="2026-01-01"
        customerName="Toko ABC"
        paymentType="tunai"
        items={[]}
        subtotal={0}
        taxTotal={0}
        grandTotal={0}
      />
    );
    expect(screen.getByText(/Pembayaran: TUNAI/)).toBeInTheDocument();
  });

  // Fix 23: Customer address
  it('renders customer address when provided', () => {
    renderWithProviders(
      <ThermalReceipt
        {...saleData}
        customerAddress="Jl. Merdeka No. 5, Jakarta"
      />
    );
    expect(screen.getByText('Jl. Merdeka No. 5, Jakarta')).toBeInTheDocument();
  });

  // Fix 24: Footer notes
  it('renders footer notes when provided', () => {
    renderWithProviders(
      <ThermalReceipt
        {...saleData}
        note1="Barang yang sudah dibeli tidak dapat dikembalikan"
        note2="Garansi 7 hari"
      />
    );
    expect(screen.getByText('Barang yang sudah dibeli tidak dapat dikembalikan')).toBeInTheDocument();
    expect(screen.getByText('Garansi 7 hari')).toBeInTheDocument();
  });

  // Fix 25: Customer points > 0
  it('renders customer points when greater than 0', () => {
    renderWithProviders(
      <ThermalReceipt {...saleData} customerPoints={1500} />
    );
    expect(screen.getByText(/Poin: 1\.500/)).toBeInTheDocument();
  });

  // Fix 25: Customer points = 0 should NOT render
  it('does not render customer points when 0', () => {
    renderWithProviders(
      <ThermalReceipt {...saleData} customerPoints={0} />
    );
    expect(screen.queryByText(/Poin:/)).not.toBeInTheDocument();
  });
});
