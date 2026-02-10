import React from 'react';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/helpers';
import { usePosStore } from '@/hooks/use-pos-store';
import { CustomerCombo } from '../customer-combo';

const API_URL = 'http://localhost:3001';

describe('CustomerCombo', () => {
  beforeEach(() => {
    usePosStore.getState().clear();
    server.use(
      http.get(`${API_URL}/api/customers`, () => {
        return HttpResponse.json({
          data: [
            { id: 'umum-id', code: '0000', name: 'UMUM', address: '', phone: '', defaultDiscount: 0, outstandingAr: '0', priceType: 1 },
            { id: 'c1', code: '0001', name: 'Toko Makmur', address: '', phone: '', defaultDiscount: 5, outstandingAr: '0', priceType: 1 },
          ],
          meta: { total: 2, page: 1, limit: 20 },
        });
      }),
      http.get(`${API_URL}/api/customers/:id`, ({ params }) => {
        if (params.id === 'c1') {
          return HttpResponse.json({
            id: 'c1', code: '0001', name: 'Toko Makmur', address: '', phone: '',
            defaultDiscount: 5, outstandingAr: '500000', priceType: 2, creditLimit: '10000000',
          });
        }
        return HttpResponse.json({
          id: 'umum-id', code: '0000', name: 'UMUM', address: '', phone: '',
          defaultDiscount: 0, outstandingAr: '0', priceType: 1, creditLimit: '0',
        });
      })
    );
  });

  it('renders customer combobox with placeholder', () => {
    renderWithProviders(<CustomerCombo />);
    expect(screen.getByText(/pilih pelanggan/i)).toBeInTheDocument();
  });

  it('updates store customerId on selection', async () => {
    const user = userEvent.setup();
    renderWithProviders(<CustomerCombo />);

    await user.click(screen.getByRole('combobox'));

    await waitFor(() => {
      expect(screen.getByText(/0001 - Toko Makmur/)).toBeInTheDocument();
    });

    await user.click(screen.getByText(/0001 - Toko Makmur/));

    expect(usePosStore.getState().customerId).toBe('c1');
  });
});
