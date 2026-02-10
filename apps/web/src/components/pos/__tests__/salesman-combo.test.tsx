import React from 'react';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/helpers';
import { usePosStore } from '@/hooks/use-pos-store';
import { SalesmanCombo } from '../salesman-combo';

const API_URL = 'http://localhost:3001';

describe('SalesmanCombo', () => {
  beforeEach(() => {
    usePosStore.getState().clear();
    server.use(
      http.get(`${API_URL}/api/salesman`, () => {
        return HttpResponse.json({
          data: [
            { id: 's1', code: 'SLS001', name: 'Budi Salesman', commissionRate: '2.5' },
            { id: 's2', code: 'SLS002', name: 'Andi Sales', commissionRate: '3' },
          ],
          meta: { total: 2, page: 1, limit: 20 },
        });
      })
    );
  });

  it('renders salesman combobox with placeholder', () => {
    renderWithProviders(<SalesmanCombo />);
    expect(screen.getByRole('combobox')).toBeInTheDocument();
    expect(screen.getByText(/pilih salesman/i)).toBeInTheDocument();
  });

  it('updates store salesmanId on selection', async () => {
    const user = userEvent.setup();
    renderWithProviders(<SalesmanCombo />);

    await user.click(screen.getByRole('combobox'));

    await waitFor(() => {
      expect(screen.getByText(/SLS001 - Budi Salesman/)).toBeInTheDocument();
    });

    await user.click(screen.getByText(/SLS001 - Budi Salesman/));

    expect(usePosStore.getState().salesmanId).toBe('s1');
  });
});
