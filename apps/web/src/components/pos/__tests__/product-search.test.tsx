import React from 'react';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/helpers';
import { ProductSearch } from '../product-search';

const API_URL = 'http://localhost:3001';

describe('ProductSearch', () => {
  beforeEach(() => {
    server.use(
      http.get(`${API_URL}/api/products`, ({ request }) => {
        const url = new URL(request.url);
        const search = url.searchParams.get('search') || '';
        if (search.includes('Indo')) {
          return HttpResponse.json({
            data: [
              { id: 'p1', code: 'BRG001', name: 'Indomie Goreng', unit: 'DUS', sellPrice1: '95000', stockActual: 100 },
              { id: 'p2', code: 'BRG002', name: 'Indomilk', unit: 'PCS', sellPrice1: '12000', stockActual: 50 },
            ],
            meta: { total: 2, page: 1, limit: 20, totalPages: 1 },
          });
        }
        return HttpResponse.json({ data: [], meta: { total: 0, page: 1, limit: 20, totalPages: 0 } });
      })
    );
  });

  it('renders search input', () => {
    renderWithProviders(<ProductSearch open onOpenChange={jest.fn()} onSelect={jest.fn()} />);
    expect(screen.getByPlaceholderText(/cari barang/i)).toBeInTheDocument();
  });

  it('displays results on search', async () => {
    const user = userEvent.setup();
    renderWithProviders(<ProductSearch open onOpenChange={jest.fn()} onSelect={jest.fn()} />);

    await user.type(screen.getByPlaceholderText(/cari barang/i), 'Indo');

    await waitFor(() => {
      expect(screen.getByText('Indomie Goreng')).toBeInTheDocument();
    });
  });

  it('calls onSelect with product on click', async () => {
    const onSelect = jest.fn();
    const user = userEvent.setup();
    renderWithProviders(<ProductSearch open onOpenChange={jest.fn()} onSelect={onSelect} />);

    await user.type(screen.getByPlaceholderText(/cari barang/i), 'Indo');

    await waitFor(() => {
      expect(screen.getByText('Indomie Goreng')).toBeInTheDocument();
    });

    await user.click(screen.getByText('Indomie Goreng'));

    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ code: 'BRG001' }));
  });

  it('shows empty message when no results', async () => {
    const user = userEvent.setup();
    renderWithProviders(<ProductSearch open onOpenChange={jest.fn()} onSelect={jest.fn()} />);

    await user.type(screen.getByPlaceholderText(/cari barang/i), 'ZZZZZ');

    await waitFor(() => {
      expect(screen.getByText(/tidak ditemukan/i)).toBeInTheDocument();
    });
  });
});
