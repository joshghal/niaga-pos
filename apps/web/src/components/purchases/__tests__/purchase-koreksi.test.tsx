import React from 'react';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/helpers';
import { useAuthStore } from '@/hooks/use-auth';
import { usePurchaseStore } from '@/hooks/use-purchase-store';
import { UserRole } from '@kompres/shared';
import { PurchaseKoreksiButton } from '../purchase-koreksi';

const API_URL = 'http://localhost:3001';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

describe('Purchase Koreksi', () => {
  beforeEach(() => {
    usePurchaseStore.getState().clear();
    useAuthStore.getState().setAuth({
      user: { id: '1', uid: 'admin', fullName: 'Admin', role: UserRole.SUPER_ADMIN },
      accessToken: 'tok',
    });
  });

  afterEach(() => {
    act(() => {
      useAuthStore.getState().logout();
      usePurchaseStore.getState().clear();
    });
  });

  it('loads existing purchase into store', async () => {
    server.use(
      http.get(`${API_URL}/api/purchases`, ({ request }) => {
        const url = new URL(request.url);
        const invoiceNumber = url.searchParams.get('invoiceNumber');
        if (invoiceNumber === 'PB-001') {
          return HttpResponse.json({
            data: [{
              id: 'pur1',
              invoiceNumber: 'PB-001',
              supplierId: 'sup1',
              items: [
                {
                  productId: 'p1',
                  product: { code: 'BRG001', name: 'Produk A', unit: 'PCS', costPrice: 8000, stockActual: 50 },
                  qty: 5,
                  purchasePrice: 7000,
                  disc1: 10,
                  disc2: 5,
                  disc3: 0,
                  disc4: 0,
                },
              ],
            }],
            meta: { total: 1, page: 1, limit: 1 },
          });
        }
        return HttpResponse.json({ data: [], meta: { total: 0, page: 1, limit: 10 } });
      })
    );

    const user = userEvent.setup();
    renderWithProviders(<PurchaseKoreksiButton />);

    await user.click(screen.getByRole('button', { name: /koreksi/i }));

    const input = await screen.findByPlaceholderText(/nomor faktur/i);
    await user.type(input, 'PB-001');
    await user.click(screen.getByRole('button', { name: /cari/i }));

    await waitFor(() => {
      const state = usePurchaseStore.getState();
      expect(state.items).toHaveLength(1);
      expect(state.items[0].productId).toBe('p1');
      expect(state.items[0].qty).toBe(5);
      expect(state.items[0].purchasePrice).toBe(7000);
    });
  });

  it('shows original values in grid', async () => {
    server.use(
      http.get(`${API_URL}/api/purchases`, () => {
        return HttpResponse.json({
          data: [{
            id: 'pur1',
            invoiceNumber: 'PB-001',
            supplierId: 'sup1',
            items: [
              {
                productId: 'p1',
                product: { code: 'BRG001', name: 'Produk B', unit: 'DUS', costPrice: 5000, stockActual: 20 },
                qty: 10,
                purchasePrice: 4500,
                disc1: 0,
                disc2: 0,
                disc3: 0,
                disc4: 0,
              },
            ],
          }],
          meta: { total: 1, page: 1, limit: 1 },
        });
      })
    );

    const user = userEvent.setup();
    renderWithProviders(<PurchaseKoreksiButton />);

    await user.click(screen.getByRole('button', { name: /koreksi/i }));

    const input = await screen.findByPlaceholderText(/nomor faktur/i);
    await user.type(input, 'PB-001');
    await user.click(screen.getByRole('button', { name: /cari/i }));

    await waitFor(() => {
      const state = usePurchaseStore.getState();
      expect(state.items[0].disc1).toBe(0);
      expect(state.supplierId).toBe('sup1');
    });
  });

  it('shows error when invoice not found', async () => {
    server.use(
      http.get(`${API_URL}/api/purchases`, () => {
        return HttpResponse.json({ data: [], meta: { total: 0, page: 1, limit: 10 } });
      })
    );

    const user = userEvent.setup();
    renderWithProviders(<PurchaseKoreksiButton />);

    await user.click(screen.getByRole('button', { name: /koreksi/i }));

    const input = await screen.findByPlaceholderText(/nomor faktur/i);
    await user.type(input, 'INVALID');
    await user.click(screen.getByRole('button', { name: /cari/i }));

    await waitFor(() => {
      expect(screen.getByText(/tidak ditemukan/i)).toBeInTheDocument();
    });
  });
});
