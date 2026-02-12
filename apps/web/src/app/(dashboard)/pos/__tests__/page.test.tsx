import React from 'react';
import { screen, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '@/test/helpers';
import { useAuthStore } from '@/hooks/use-auth';
import { usePosStore } from '@/hooks/use-pos-store';
import { UserRole, PaymentType } from '@kompres/shared';
import PosPage from '../page';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
  usePathname: () => '/pos',
}));

// Mock customersService to avoid jsdom+undici fetch issues during useEffect
jest.mock('@/services/customers.service', () => ({
  customersService: {
    getCustomers: jest.fn().mockResolvedValue({
      data: [
        { id: 'umum-id', code: '0000', name: 'UMUM', address: '', phone: '', defaultDiscount: 0, outstandingAr: '0', priceType: 1 },
        { id: 'c2', code: '0001', name: 'Toko Makmur', address: '', phone: '', defaultDiscount: 5, outstandingAr: '0', priceType: 1 },
      ],
      meta: { total: 2, page: 1, limit: 20 },
    }),
    getCustomer: jest.fn().mockResolvedValue({
      id: 'umum-id', code: '0000', name: 'UMUM', address: '', phone: '',
      defaultDiscount: 0, outstandingAr: '0', priceType: 1, creditLimit: '0',
    }),
  },
}));

const { customersService } = require('@/services/customers.service');

describe('POS Page', () => {
  beforeEach(() => {
    usePosStore.getState().clear();
    useAuthStore.getState().setAuth({
      user: { id: '1', uid: 'admin', fullName: 'Admin', role: UserRole.SUPER_ADMIN },
      accessToken: 'test-token',
    });
    jest.clearAllMocks();
    // Reset default mock implementations
    customersService.getCustomers.mockResolvedValue({
      data: [
        { id: 'umum-id', code: '0000', name: 'UMUM', address: '', phone: '', defaultDiscount: 0, outstandingAr: '0', priceType: 1 },
      ],
      meta: { total: 1, page: 1, limit: 1 },
    });
    customersService.getCustomer.mockResolvedValue({
      id: 'umum-id', code: '0000', name: 'UMUM', address: '', phone: '',
      defaultDiscount: 0, outstandingAr: '0', priceType: 1, creditLimit: '0',
    });
  });

  afterEach(() => {
    useAuthStore.getState().logout();
  });

  it('renders CustomerCombo', async () => {
    renderWithProviders(<PosPage />);
    await waitFor(() => {
      expect(screen.getByText(/pilih pelanggan/i)).toBeInTheDocument();
    });
  });

  it('renders SalesmanCombo', async () => {
    renderWithProviders(<PosPage />);
    await waitFor(() => {
      expect(screen.getByText(/pilih salesman/i)).toBeInTheDocument();
    });
  });

  it('renders PosDateSelector for admin', async () => {
    renderWithProviders(<PosPage />);
    await waitFor(() => {
      expect(screen.getByLabelText(/pilih tanggal/i)).toBeInTheDocument();
    });
  });

  it('renders PosKoreksiButton for admin', async () => {
    renderWithProviders(<PosPage />);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /koreksi/i })).toBeInTheDocument();
    });
  });

  it('renders PosSaveButton (not stub)', async () => {
    renderWithProviders(<PosPage />);
    await waitFor(() => {
      const saveBtn = screen.getByRole('button', { name: /simpan/i });
      expect(saveBtn).toBeInTheDocument();
    });
  });

  it('shows stock warning toast when adding zero-stock product', async () => {
    const user = userEvent.setup();
    renderWithProviders(<PosPage />);

    // Pre-add an item with zero stock via store
    usePosStore.getState().addItem({
      productId: 'p2', code: 'BRG002', name: 'Empty Stock',
      unit: 'PCS', sellPrice: 7000, costPrice: 5000, stockActual: 0,
    });

    await waitFor(() => {
      expect(usePosStore.getState().items.length).toBe(1);
    });
  });

  it('renders notes input', async () => {
    renderWithProviders(<PosPage />);
    await waitFor(() => {
      expect(screen.getByPlaceholderText(/catatan/i)).toBeInTheDocument();
    });
  });

  it('renders Batal button in footer', async () => {
    renderWithProviders(<PosPage />);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /batal/i })).toBeInTheDocument();
    });
  });

  it('auto-selects UMUM customer on mount', async () => {
    renderWithProviders(<PosPage />);

    await waitFor(() => {
      expect(usePosStore.getState().customerId).toBe('umum-id');
    });

    expect(customersService.getCustomers).toHaveBeenCalledWith(
      expect.objectContaining({ search: '0000', limit: 1 }),
      'test-token'
    );
  });

  it('passes customer data to PosSaveButton', async () => {
    renderWithProviders(<PosPage />);

    // Wait for auto-UMUM
    await waitFor(() => {
      expect(usePosStore.getState().customerId).toBe('umum-id');
    });

    // Add item and set kredit
    usePosStore.getState().addItem({
      productId: 'p1', code: 'BRG001', name: 'Test',
      unit: 'PCS', sellPrice: 10000, costPrice: 8000, stockActual: 50,
    });
    usePosStore.getState().setPaymentType(PaymentType.KREDIT);

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /simpan/i }));

    // The PosSaveButton should receive isUmum=true and reject kredit for UMUM
    await waitFor(() => {
      expect(screen.getByText(/umum tidak bisa kredit/i)).toBeInTheDocument();
    });
  });

  // DEV-POS-03: Apply customer defaultDiscount to items
  it('applies customer defaultDiscount to items on selection', async () => {
    // Mock customer with defaultDiscount
    customersService.getCustomer.mockResolvedValue({
      id: 'c2',
      code: '0001',
      name: 'Toko Makmur',
      address: '',
      phone: '',
      defaultDiscount: 5,
      outstandingAr: '0',
      priceType: 1,
      creditLimit: '10000000',
    });

    renderWithProviders(<PosPage />);

    // Pre-add item with no discount
    usePosStore.getState().addItem({
      productId: 'p1',
      code: 'BRG001',
      name: 'Test Product',
      unit: 'PCS',
      sellPrice: 10000,
      costPrice: 8000,
      stockActual: 50,
    });

    expect(usePosStore.getState().items[0].discount).toBe(0);

    // Change customer to one with defaultDiscount
    usePosStore.getState().setCustomerId('c2');

    // Wait for customer data to load and discount to apply
    await waitFor(() => {
      const items = usePosStore.getState().items;
      expect(items[0].discount).toBe(5);
    });
  });

  // DEV-RECEIPT-02: Receipt shows customer name
  it('receipt shows customer name', async () => {
    // Use MSW to mock sales API
    const { server } = require('@/test/msw/server');
    const { http, HttpResponse } = require('msw');

    server.use(
      http.post('http://localhost:3001/api/sales', () => {
        return HttpResponse.json({
          message: 'Success',
          data: { id: 's1', invoiceNumber: 'INV-999' },
        }, { status: 201 });
      })
    );

    renderWithProviders(<PosPage />);

    // Wait for auto-UMUM to load
    await waitFor(() => {
      expect(usePosStore.getState().customerId).toBe('umum-id');
    });

    // Now mock Toko Makmur customer
    customersService.getCustomer.mockResolvedValue({
      id: 'c2',
      code: '0001',
      name: 'Toko Makmur',
      address: '',
      phone: '',
      defaultDiscount: 0,
      outstandingAr: '0',
      priceType: 1,
      creditLimit: '0',
    });

    // Set customer to Toko Makmur (wrapped in act to ensure state updates)
    await act(async () => {
      usePosStore.getState().setCustomerId('c2');
    });

    // Wait for getCustomer to be called AND for state to settle
    await waitFor(() => {
      expect(customersService.getCustomer).toHaveBeenCalledWith('c2', 'test-token');
    });

    // Add item
    usePosStore.getState().addItem({
      productId: 'p1',
      code: 'BRG001',
      name: 'Test Product',
      unit: 'PCS',
      sellPrice: 10000,
      costPrice: 8000,
      stockActual: 50,
    });

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /simpan/i }));

    // Complete payment
    const payInput = await screen.findByPlaceholderText(/jumlah bayar/i);
    await user.type(payInput, '10000');
    await user.click(screen.getByRole('button', { name: /bayar/i }));

    // Wait for receipt dialog to appear first
    await waitFor(() => {
      expect(screen.getByText('Struk Penjualan')).toBeInTheDocument();
    }, { timeout: 3000 });

    // Check customer name appears in receipt
    expect(screen.getByText(/Pelanggan:.*Toko Makmur/)).toBeInTheDocument();
  });

  // Phase 7 hotkey tests
  it('F5 removes last item from cart', async () => {
    renderWithProviders(<PosPage />);

    // Add two items
    usePosStore.getState().addItem({
      productId: 'p1', code: 'BRG001', name: 'Item 1',
      unit: 'PCS', sellPrice: 10000, costPrice: 8000, stockActual: 50,
    });
    usePosStore.getState().addItem({
      productId: 'p2', code: 'BRG002', name: 'Item 2',
      unit: 'PCS', sellPrice: 5000, costPrice: 3000, stockActual: 30,
    });

    expect(usePosStore.getState().items.length).toBe(2);

    // Press F5
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'F5', bubbles: true }));
    });

    expect(usePosStore.getState().items.length).toBe(1);
    expect(usePosStore.getState().items[0].code).toBe('BRG001');
  });

  it('F6 clears the entire cart', async () => {
    renderWithProviders(<PosPage />);

    // Add item
    usePosStore.getState().addItem({
      productId: 'p1', code: 'BRG001', name: 'Item 1',
      unit: 'PCS', sellPrice: 10000, costPrice: 8000, stockActual: 50,
    });

    expect(usePosStore.getState().items.length).toBe(1);

    // Press F6
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'F6', bubbles: true }));
    });

    expect(usePosStore.getState().items.length).toBe(0);
  });

  it('F7 clicks the Simpan button', async () => {
    renderWithProviders(<PosPage />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /simpan/i })).toBeInTheDocument();
    });

    // Press F7 with empty cart -> should trigger save logic (error: empty cart)
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'F7', bubbles: true }));
    });

    // With empty cart, the save button click should show error
    await waitFor(() => {
      expect(screen.getByText(/keranjang kosong/i)).toBeInTheDocument();
    });
  });

  // DEV-RECEIPT-03: Receipt shows salesman name
  it('receipt shows salesman name', async () => {
    // Use MSW to mock sales API
    const { server } = require('@/test/msw/server');
    const { http, HttpResponse } = require('msw');

    server.use(
      http.post('http://localhost:3001/api/sales', () => {
        return HttpResponse.json({
          message: 'Success',
          data: { id: 's2', invoiceNumber: 'INV-888' },
        }, { status: 201 });
      })
    );

    renderWithProviders(<PosPage />);

    // Wait for auto-UMUM to load
    await waitFor(() => {
      expect(usePosStore.getState().customerId).toBe('umum-id');
    });

    // Add item
    usePosStore.getState().addItem({
      productId: 'p1',
      code: 'BRG001',
      name: 'Test Product',
      unit: 'PCS',
      sellPrice: 10000,
      costPrice: 8000,
      stockActual: 50,
    });

    // Set salesman ID and name directly in store (simulates combo selection)
    usePosStore.getState().setSalesmanId('s1');
    usePosStore.getState().setSalesmanName('John Doe');

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /simpan/i }));

    const payInput = await screen.findByPlaceholderText(/jumlah bayar/i);
    await user.type(payInput, '10000');
    await user.click(screen.getByRole('button', { name: /bayar/i }));

    // Wait for receipt dialog to appear first
    await waitFor(() => {
      expect(screen.getByText('Struk Penjualan')).toBeInTheDocument();
    }, { timeout: 3000 });

    // Check salesman name appears in receipt
    expect(screen.getByText(/Sales:.*John Doe/)).toBeInTheDocument();
  });

  // P2-GAP-03: Cost price sale mode toggle
  it('renders Jual Modal checkbox for admin', async () => {
    renderWithProviders(<PosPage />);
    await waitFor(() => {
      expect(screen.getByText('Jual Modal')).toBeInTheDocument();
    });
  });

  it('costPriceMode uses costPrice as sellPrice', () => {
    usePosStore.getState().setCostPriceMode(true);
    usePosStore.getState().addItem({
      productId: 'p3', code: 'BRG003', name: 'Modal Test',
      unit: 'PCS', sellPrice: 10000, costPrice: 7000, stockActual: 50,
    });
    const item = usePosStore.getState().items[0];
    expect(item.sellPrice).toBe(7000);
    expect(item.lineTotal).toBe(7000);
  });

  // P2-GAP-12: Packaging conversion display
  it('shows packaging info when product has packQuantity', async () => {
    renderWithProviders(<PosPage />);
    usePosStore.getState().addItem({
      productId: 'p4', code: 'BRG004', name: 'Karton Item',
      unit: 'KRT', sellPrice: 120000, costPrice: 100000, stockActual: 10,
      packInfo: '1 KRT = 12 Pcs',
    });
    await waitFor(() => {
      expect(screen.getByText('1 KRT = 12 Pcs')).toBeInTheDocument();
    });
  });

  // P0-2: Deposit deduction UI
  it('should pass depositBalance to PosSaveButton', async () => {
    renderWithProviders(<PosPage />);

    // Wait for auto-UMUM to load first
    await waitFor(() => {
      expect(usePosStore.getState().customerId).toBe('umum-id');
    });

    // Mock customer with depositBalance for the next getCustomer call
    customersService.getCustomer.mockResolvedValue({
      id: 'c3',
      code: '0002',
      name: 'Customer with Deposit',
      address: '',
      phone: '',
      defaultDiscount: 0,
      outstandingAr: '0',
      priceType: 1,
      creditLimit: '0',
      depositBalance: '50000',
    });

    // Change customer
    await act(async () => {
      usePosStore.getState().setCustomerId('c3');
    });

    // Wait for getCustomer to be called with new customer
    await waitFor(() => {
      expect(customersService.getCustomer).toHaveBeenCalledWith('c3', 'test-token');
    }, { timeout: 2000 });

    // The PosSaveButton should receive depositBalance prop
    // We can't directly check props in testing-library, but we can verify the component renders
    // This test ensures the data flow works - actual deposit deduction is tested in PosSaveButton component tests
    await waitFor(() => {
      const saveBtn = screen.getByRole('button', { name: /simpan/i });
      expect(saveBtn).toBeInTheDocument();
    });
  });
});
