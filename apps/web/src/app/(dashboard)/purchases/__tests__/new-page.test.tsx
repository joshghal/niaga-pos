import React from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/helpers';
import { useAuthStore } from '@/hooks/use-auth';
import { usePurchaseStore } from '@/hooks/use-purchase-store';
import { UserRole } from '@kompres/shared';
import NewPurchasePage from '../new/page';

// In jsdom, apiClient uses API_BASE='' so fetch goes to http://localhost/api/...
const API_URL = 'http://localhost:3001';
const JSDOM_URL = 'http://localhost';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
  usePathname: () => '/purchases/new',
  useSearchParams: () => new URLSearchParams(),
}));

describe('New Purchase Page', () => {
  beforeEach(() => {
    usePurchaseStore.getState().clear();
    useAuthStore.getState().setAuth({
      user: { id: '1', uid: 'admin', fullName: 'Admin', role: UserRole.SUPER_ADMIN },
      accessToken: 'test-token',
    });
    server.use(
      http.get(`${API_URL}/api/suppliers`, () => {
        return HttpResponse.json({
          data: [
            { id: 'sup1', code: 'SUP001', name: 'PT Indofood', address: 'Jakarta', phone: '021-123', outstandingAp: '0' },
          ],
          meta: { total: 1, page: 1, limit: 20 },
        });
      }),
      http.get(`${API_URL}/api/products/lookup`, () => {
        return HttpResponse.json({
          message: 'Barang ditemukan',
          data: {
            id: 'p1', code: 'BRG001', barcode: '8990001234567',
            name: 'Indomie Goreng', unit: 'DUS',
            costPrice: '85000', sellPrice1: '95000', stockActual: 100,
          },
        });
      }),
    );
  });

  afterEach(() => {
    useAuthStore.getState().logout();
  });

  it('renders barcode input in grid', () => {
    renderWithProviders(<NewPurchasePage />);
    expect(screen.getByPlaceholderText(/kode barang/i)).toBeInTheDocument();
  });

  it('renders supplier selector', () => {
    renderWithProviders(<NewPurchasePage />);
    expect(screen.getByText(/pilih supplier/i)).toBeInTheDocument();
  });

  it('renders payment type selector (Tunai/Kredit)', () => {
    renderWithProviders(<NewPurchasePage />);
    expect(screen.getByLabelText('Tunai')).toBeInTheDocument();
    expect(screen.getByLabelText('Kredit')).toBeInTheDocument();
  });

  it('renders toolbar with all VB6 buttons', () => {
    renderWithProviders(<NewPurchasePage />);
    expect(screen.getByRole('button', { name: /cari/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /simpan/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /hapus/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /batal/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /supplier/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /kalkulator/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /histori/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /lap\.beli/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /barang/i })).toBeInTheDocument();
  });

  it('renders Otomatis and Koreksi buttons', () => {
    renderWithProviders(<NewPurchasePage />);
    expect(screen.getByText('Otomatis')).toBeInTheDocument();
    expect(screen.getByText('Koreksi')).toBeInTheDocument();
  });

  it('renders invoice number input', () => {
    renderWithProviders(<NewPurchasePage />);
    expect(screen.getByPlaceholderText('Nomor Faktur')).toBeInTheDocument();
  });

  it('sends correct field names in purchase payload', async () => {
    let capturedPayload: any = null;
    server.use(
      http.post(`${JSDOM_URL}/api/purchases`, async ({ request }) => {
        capturedPayload = await request.json();
        return HttpResponse.json({
          message: 'Success',
          data: { id: 'pur1', invoiceNumber: 'PUR-001' },
        }, { status: 201 });
      })
    );

    // Set up store with supplier and item
    usePurchaseStore.getState().setSupplierId('sup1');
    usePurchaseStore.getState().addItem({
      productId: 'p1', code: 'BRG001', name: 'Indomie',
      unit: 'DUS', purchasePrice: 85000,
      qty: 2, disc1: 5, disc2: 3,
    });

    renderWithProviders(<NewPurchasePage />);

    fireEvent.click(screen.getByRole('button', { name: /simpan/i }));

    await waitFor(() => {
      expect(capturedPayload).not.toBeNull();
    });

    // Backend expects 'details' not 'items'
    expect(capturedPayload.details).toBeDefined();
    expect(capturedPayload.items).toBeUndefined();

    // Backend expects 'quantity' not 'qty'
    const detail = capturedPayload.details[0];
    expect(detail.quantity).toBe(2);
    expect(detail.qty).toBeUndefined();

    // Backend expects 'discount1-4' not 'disc1-4'
    expect(detail.discount1).toBe(5);
    expect(detail.discount2).toBe(3);
    expect(detail.disc1).toBeUndefined();
    expect(detail.disc2).toBeUndefined();
  });

  it('shows DP and Jatuh Tempo for kredit', async () => {
    renderWithProviders(<NewPurchasePage />);

    const user = userEvent.setup();
    await user.click(screen.getByLabelText('Kredit'));

    expect(screen.getByText('DP:')).toBeInTheDocument();
    expect(screen.getByText('Jatuh Tempo:')).toBeInTheDocument();
  });

  // P0-7: Purchase checkboxes
  it('renders Potong Kas checkbox', () => {
    renderWithProviders(<NewPurchasePage />);
    expect(screen.getByText('Potong Kas')).toBeInTheDocument();
  });

  it('renders Validasi checkbox', () => {
    renderWithProviders(<NewPurchasePage />);
    expect(screen.getByText('Validasi')).toBeInTheDocument();
  });

  it('renders Tampilkan Harga Jual checkbox', () => {
    renderWithProviders(<NewPurchasePage />);
    expect(screen.getByText(/tampilkan harga jual/i)).toBeInTheDocument();
  });

  it('renders total label', () => {
    renderWithProviders(<NewPurchasePage />);
    expect(screen.getByText('Total Nilai Pembelian')).toBeInTheDocument();
  });

  it('Otomatis generates invoice number', async () => {
    renderWithProviders(<NewPurchasePage />);

    const user = userEvent.setup();
    await user.click(screen.getByText('Otomatis'));

    const input = screen.getByPlaceholderText('Nomor Faktur') as HTMLInputElement;
    expect(input.value).toMatch(/^NB-/);
  });
});
