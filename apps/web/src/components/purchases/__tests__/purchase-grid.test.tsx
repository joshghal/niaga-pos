import React from 'react';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/helpers';
import { useAuthStore } from '@/hooks/use-auth';
import { usePurchaseStore } from '@/hooks/use-purchase-store';
import { UserRole } from '@kompres/shared';
import { PurchaseGrid } from '../purchase-grid';

const API_URL = 'http://localhost:3001';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

describe('PurchaseGrid', () => {
  beforeEach(() => {
    usePurchaseStore.getState().clear();
    useAuthStore.getState().setAuth({
      user: { id: '1', uid: 'admin', fullName: 'Admin', role: UserRole.SUPER_ADMIN },
      accessToken: 'tok',
    });

    server.use(
      http.get(`${API_URL}/api/products/lookup`, ({ request }) => {
        const url = new URL(request.url);
        const barcode = url.searchParams.get('barcode');
        if (barcode === 'BRG001') {
          return HttpResponse.json({
            message: 'Barang ditemukan',
            data: {
              id: 'p1', code: 'BRG001', barcode: 'BRG001', name: 'Produk A', unit: 'PCS',
              costPrice: 8000, sellPrice1: '10000', stockActual: 50,
            },
          });
        }
        return new HttpResponse(null, { status: 404 });
      })
    );
  });

  afterEach(() => {
    act(() => {
      useAuthStore.getState().logout();
      usePurchaseStore.getState().clear();
    });
  });

  it('renders 4 discount columns (Disc1-4)', () => {
    renderWithProviders(<PurchaseGrid />);

    expect(screen.getByText('Disc1')).toBeInTheDocument();
    expect(screen.getByText('Disc2')).toBeInTheDocument();
    expect(screen.getByText('Disc3')).toBeInTheDocument();
    expect(screen.getByText('Disc4')).toBeInTheDocument();
  });

  it('renders Harga Beli column', () => {
    renderWithProviders(<PurchaseGrid />);

    expect(screen.getByText('Harga Beli')).toBeInTheDocument();
  });

  it('barcode input looks up product', async () => {
    const user = userEvent.setup();
    renderWithProviders(<PurchaseGrid />);

    const input = screen.getByPlaceholderText(/kode barang/i);
    await user.type(input, 'BRG001');
    await user.keyboard('{Enter}');

    await waitFor(() => {
      expect(usePurchaseStore.getState().items).toHaveLength(1);
      expect(usePurchaseStore.getState().items[0].code).toBe('BRG001');
    });
  });

  it('Enter moves to next row', async () => {
    const user = userEvent.setup();
    renderWithProviders(<PurchaseGrid />);

    const input = screen.getByPlaceholderText(/kode barang/i);
    await user.type(input, 'BRG001');
    await user.keyboard('{Enter}');

    await waitFor(() => {
      expect(usePurchaseStore.getState().items).toHaveLength(1);
    });

    // After adding, input should be cleared for next entry
    await waitFor(() => {
      expect(screen.getByPlaceholderText(/kode barang/i)).toHaveValue('');
    });
  });

  it('Delete removes row', async () => {
    usePurchaseStore.getState().addItem({
      productId: 'p1', code: 'BRG001', name: 'Produk A', unit: 'PCS', purchasePrice: 8000,
    });

    const user = userEvent.setup();
    renderWithProviders(<PurchaseGrid />);

    // Verify item is in the grid
    expect(screen.getByText('BRG001')).toBeInTheDocument();

    // Click delete button
    const deleteBtn = screen.getByRole('button', { name: /hapus/i });
    await user.click(deleteBtn);

    expect(usePurchaseStore.getState().items).toHaveLength(0);
  });

  // P2-GAP-10: Last purchase price display
  it('renders Harga Beli Terakhir column header', () => {
    renderWithProviders(<PurchaseGrid />);
    expect(screen.getByText('Harga Beli Terakhir')).toBeInTheDocument();
  });

  // P2-GAP-11: Auto sell price preview
  it('renders Preview Harga Jual column header', () => {
    renderWithProviders(<PurchaseGrid />);
    expect(screen.getByText('Preview Harga Jual')).toBeInTheDocument();
  });

  it('shows last purchase price for items', () => {
    usePurchaseStore.getState().addItem({
      productId: 'p1', code: 'BRG001', name: 'Produk A', unit: 'PCS',
      purchasePrice: 8000, lastPurchasePrice: 7500, margin: 25,
    });

    renderWithProviders(<PurchaseGrid />);
    // lastPurchasePrice = 7500 should be displayed
    expect(screen.getByText('7.500')).toBeInTheDocument();
  });
});
