import React from 'react';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/helpers';
import { useAuthStore } from '@/hooks/use-auth';
import { usePosStore } from '@/hooks/use-pos-store';
import { UserRole } from '@kompres/shared';
import { PosKoreksiButton } from '../pos-koreksi';

const API_URL = 'http://localhost:3001';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

describe('POS Koreksi', () => {
  afterEach(() => {
    act(() => {
      useAuthStore.getState().logout();
      usePosStore.getState().clear();
    });
  });

  it('only renders Koreksi button for admin role', () => {
    useAuthStore.getState().setAuth({
      user: { id: '1', uid: 'kasir', fullName: 'Kasir', role: UserRole.CASHIER },
      accessToken: 'tok',
    });

    renderWithProviders(<PosKoreksiButton />);

    expect(screen.queryByRole('button', { name: /koreksi/i })).not.toBeInTheDocument();
  });

  it('renders Koreksi button for admin', () => {
    useAuthStore.getState().setAuth({
      user: { id: '1', uid: 'admin', fullName: 'Admin', role: UserRole.SUPER_ADMIN },
      accessToken: 'tok',
    });

    renderWithProviders(<PosKoreksiButton />);

    expect(screen.getByRole('button', { name: /koreksi/i })).toBeInTheDocument();
  });

  it('opens invoice lookup dialog on click', async () => {
    useAuthStore.getState().setAuth({
      user: { id: '1', uid: 'admin', fullName: 'Admin', role: UserRole.SUPER_ADMIN },
      accessToken: 'tok',
    });

    const user = userEvent.setup();
    renderWithProviders(<PosKoreksiButton />);

    await user.click(screen.getByRole('button', { name: /koreksi/i }));

    await waitFor(() => {
      expect(screen.getByPlaceholderText(/nomor faktur/i)).toBeInTheDocument();
    });
  });

  it('loads existing sale items into cart', async () => {
    server.use(
      http.get(`${API_URL}/api/sales`, ({ request }) => {
        const url = new URL(request.url);
        const search = url.searchParams.get('search');
        if (search === 'INV-001') {
          return HttpResponse.json({
            data: [{ id: 's1', invoiceNumber: 'INV-001' }],
            meta: { total: 1, page: 1, limit: 10 },
          });
        }
        return HttpResponse.json({ data: [], meta: { total: 0, page: 1, limit: 10 } });
      }),
      http.get(`${API_URL}/api/sales/:id`, () => {
        return HttpResponse.json({
          data: {
            id: 's1',
            invoiceNumber: 'INV-001',
            customerId: 'c1',
            salesmanId: 'sl1',
            paymentType: 'tunai',
            saleDate: '2026-02-10',
            details: [
              {
                productId: 'p1',
                product: { id: 'p1', code: 'BRG001', name: 'Produk A', unit: 'PCS', barcode: '123' },
                quantity: 3,
                sellPrice: '10000',
                discountPct: '0',
              },
            ],
          },
        });
      })
    );

    useAuthStore.getState().setAuth({
      user: { id: '1', uid: 'admin', fullName: 'Admin', role: UserRole.SUPER_ADMIN },
      accessToken: 'tok',
    });

    const user = userEvent.setup();
    renderWithProviders(<PosKoreksiButton />);

    await user.click(screen.getByRole('button', { name: /koreksi/i }));

    const input = await screen.findByPlaceholderText(/nomor faktur/i);
    await user.type(input, 'INV-001');
    await user.click(screen.getByRole('button', { name: /cari/i }));

    await waitFor(() => {
      const state = usePosStore.getState();
      expect(state.items).toHaveLength(1);
      expect(state.items[0].productId).toBe('p1');
      expect(state.items[0].qty).toBe(3);
    });
  });

  describe('DEV-KOREKSI-01: API call parameter format', () => {
    it('should pass token as RequestOptions object not string', async () => {
      let authHeader = '';
      server.use(
        http.get(`${API_URL}/api/sales`, ({ request }) => {
          authHeader = request.headers.get('Authorization') || '';
          const url = new URL(request.url);
          const search = url.searchParams.get('search');
          if (search === 'INV-002') {
            return HttpResponse.json({
              data: [{ id: 's2', invoiceNumber: 'INV-002' }],
              meta: { total: 1, page: 1, limit: 10 },
            });
          }
          return HttpResponse.json({ data: [], meta: { total: 0, page: 1, limit: 10 } });
        }),
        http.get(`${API_URL}/api/sales/:id`, () => {
          return HttpResponse.json({
            data: {
              id: 's2',
              invoiceNumber: 'INV-002',
              customerId: 'c2',
              details: [],
            },
          });
        })
      );

      useAuthStore.getState().setAuth({
        user: { id: '1', uid: 'admin', fullName: 'Admin', role: UserRole.SUPER_ADMIN },
        accessToken: 'test-token-123',
      });

      const user = userEvent.setup();
      renderWithProviders(<PosKoreksiButton />);

      await user.click(screen.getByRole('button', { name: /koreksi/i }));
      const input = await screen.findByPlaceholderText(/nomor faktur/i);
      await user.type(input, 'INV-002');
      await user.click(screen.getByRole('button', { name: /cari/i }));

      // After fix, Authorization header should be present
      await waitFor(() => {
        expect(authHeader).toBe('Bearer test-token-123');
      });
    });
  });

  describe('DEV-KOREKSI-02: Correct API flow and field mapping', () => {
    it('should use search param instead of invoiceNumber and fetch full details', async () => {
      let searchParam = '';
      let fetchedSaleId = '';

      server.use(
        http.get(`${API_URL}/api/sales`, ({ request }) => {
          const url = new URL(request.url);
          searchParam = url.searchParams.get('search') || '';
          if (searchParam === 'INV-003') {
            return HttpResponse.json({
              data: [{ id: 's3', invoiceNumber: 'INV-003' }],
              meta: { total: 1, page: 1, limit: 10 },
            });
          }
          return HttpResponse.json({ data: [], meta: { total: 0, page: 1, limit: 10 } });
        }),
        http.get(`${API_URL}/api/sales/:id`, ({ params }) => {
          fetchedSaleId = params.id as string;
          return HttpResponse.json({
            data: {
              id: 's3',
              invoiceNumber: 'INV-003',
              customerId: 'c3',
              salesmanId: 'sl1',
              paymentType: 'tunai',
              saleDate: '2026-02-10',
              details: [
                {
                  productId: 'p1',
                  product: { id: 'p1', code: 'BRG001', name: 'Produk A', unit: 'PCS', barcode: '123' },
                  quantity: 5,
                  sellPrice: '12000',
                  discountPct: '10',
                },
              ],
            },
          });
        })
      );

      useAuthStore.getState().setAuth({
        user: { id: '1', uid: 'admin', fullName: 'Admin', role: UserRole.SUPER_ADMIN },
        accessToken: 'test-token',
      });

      const user = userEvent.setup();
      renderWithProviders(<PosKoreksiButton />);

      await user.click(screen.getByRole('button', { name: /koreksi/i }));
      const input = await screen.findByPlaceholderText(/nomor faktur/i);
      await user.type(input, 'INV-003');
      await user.click(screen.getByRole('button', { name: /cari/i }));

      // After fix, should use search param and fetch full sale details
      await waitFor(() => {
        expect(searchParam).toBe('INV-003');
        expect(fetchedSaleId).toBe('s3');
        const state = usePosStore.getState();
        expect(state.items).toHaveLength(1);
        expect(state.items[0].qty).toBe(5);
        expect(state.items[0].sellPrice).toBe(12000);
      });
    });
  });

  describe('DEV-POS-05: Koreksi restores sale metadata', () => {
    it('restores paymentType, salesmanId, saleDate, notes from original sale', async () => {
      server.use(
        http.get(`${API_URL}/api/sales`, ({ request }) => {
          const url = new URL(request.url);
          const search = url.searchParams.get('search');
          if (search === 'INV-FULL') {
            return HttpResponse.json({
              data: [{ id: 'sf1', invoiceNumber: 'INV-FULL' }],
              meta: { total: 1, page: 1, limit: 10 },
            });
          }
          return HttpResponse.json({ data: [], meta: { total: 0, page: 1, limit: 10 } });
        }),
        http.get(`${API_URL}/api/sales/:id`, () => {
          return HttpResponse.json({
            data: {
              id: 'sf1',
              invoiceNumber: 'INV-FULL',
              customerId: 'c5',
              salesmanId: 'sl5',
              paymentType: 'kredit',
              saleDate: '2026-01-15',
              notes: 'Catatan penting',
              details: [
                {
                  productId: 'p1',
                  product: { id: 'p1', code: 'BRG001', name: 'Produk A', unit: 'PCS', barcode: '123' },
                  quantity: 2,
                  sellPrice: '15000',
                  discountPct: '5',
                },
              ],
            },
          });
        })
      );

      useAuthStore.getState().setAuth({
        user: { id: '1', uid: 'admin', fullName: 'Admin', role: UserRole.SUPER_ADMIN },
        accessToken: 'tok',
      });

      const user = userEvent.setup();
      renderWithProviders(<PosKoreksiButton />);

      await user.click(screen.getByRole('button', { name: /koreksi/i }));
      const input = await screen.findByPlaceholderText(/nomor faktur/i);
      await user.type(input, 'INV-FULL');
      await user.click(screen.getByRole('button', { name: /cari/i }));

      await waitFor(() => {
        const state = usePosStore.getState();
        expect(state.customerId).toBe('c5');
        expect(state.paymentType).toBe('kredit');
        expect(state.salesmanId).toBe('sl5');
        expect(state.saleDate).toBe('2026-01-15');
        expect(state.notes).toBe('Catatan penting');
        // Items should also be loaded
        expect(state.items).toHaveLength(1);
        expect(state.items[0].qty).toBe(2);
        expect(state.items[0].discount).toBe(5);
      });
    });

    it('handles missing optional fields gracefully', async () => {
      server.use(
        http.get(`${API_URL}/api/sales`, ({ request }) => {
          const url = new URL(request.url);
          const search = url.searchParams.get('search');
          if (search === 'INV-MIN') {
            return HttpResponse.json({
              data: [{ id: 'sm1', invoiceNumber: 'INV-MIN' }],
              meta: { total: 1, page: 1, limit: 10 },
            });
          }
          return HttpResponse.json({ data: [], meta: { total: 0, page: 1, limit: 10 } });
        }),
        http.get(`${API_URL}/api/sales/:id`, () => {
          return HttpResponse.json({
            data: {
              id: 'sm1',
              invoiceNumber: 'INV-MIN',
              customerId: 'c6',
              // salesmanId is missing
              paymentType: 'tunai',
              saleDate: '2026-02-01',
              // notes is missing
              details: [],
            },
          });
        })
      );

      useAuthStore.getState().setAuth({
        user: { id: '1', uid: 'admin', fullName: 'Admin', role: UserRole.SUPER_ADMIN },
        accessToken: 'tok',
      });

      const user = userEvent.setup();
      renderWithProviders(<PosKoreksiButton />);

      await user.click(screen.getByRole('button', { name: /koreksi/i }));
      const input = await screen.findByPlaceholderText(/nomor faktur/i);
      await user.type(input, 'INV-MIN');
      await user.click(screen.getByRole('button', { name: /cari/i }));

      await waitFor(() => {
        const state = usePosStore.getState();
        expect(state.customerId).toBe('c6');
        expect(state.paymentType).toBe('tunai');
        expect(state.salesmanId).toBeNull();
        expect(state.saleDate).toBe('2026-02-01');
        expect(state.notes).toBe('');
      });
    });
  });
});
