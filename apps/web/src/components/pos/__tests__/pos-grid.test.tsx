import React from 'react';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/helpers';
import { usePosStore } from '@/hooks/use-pos-store';
import { PosGrid } from '../pos-grid';

const API_URL = 'http://localhost:3001';

describe('PosGrid', () => {
  beforeEach(() => {
    usePosStore.getState().clear();
    server.use(
      http.get(`${API_URL}/api/products/lookup`, ({ request }) => {
        const url = new URL(request.url);
        const barcode = url.searchParams.get('barcode');
        if (barcode === 'BRG001') {
          return HttpResponse.json({
            message: 'Barang ditemukan',
            data: {
              id: 'p1', code: 'BRG001', barcode: '8990001234567',
              name: 'Indomie Goreng', unit: 'DUS',
              costPrice: '85000', sellPrice1: '95000', stockActual: 100,
            },
          });
        }
        return HttpResponse.json({ statusCode: 404, message: 'Not found' }, { status: 404 });
      })
    );
  });

  it('renders table with expected column headers', () => {
    renderWithProviders(<PosGrid />);
    expect(screen.getByText('#')).toBeInTheDocument();
    expect(screen.getByText('Kode')).toBeInTheDocument();
    expect(screen.getByText('Nama Barang')).toBeInTheDocument();
    expect(screen.getByText('Satuan')).toBeInTheDocument();
    expect(screen.getByText('Qty')).toBeInTheDocument();
    expect(screen.getByText('Harga')).toBeInTheDocument();
    expect(screen.getByText('Disc%')).toBeInTheDocument();
    expect(screen.getByText('Total')).toBeInTheDocument();
  });

  it('renders barcode input', () => {
    renderWithProviders(<PosGrid />);
    expect(screen.getByPlaceholderText(/kode\/barcode/i)).toBeInTheDocument();
  });

  it('on Enter in barcode input: adds product row on successful lookup', async () => {
    const user = userEvent.setup();
    renderWithProviders(<PosGrid />);

    const input = screen.getByPlaceholderText(/kode\/barcode/i);
    await user.type(input, 'BRG001');
    await user.keyboard('{Enter}');

    await waitFor(() => {
      expect(screen.getByText('Indomie Goreng')).toBeInTheDocument();
    });
  });

  it('parses qty*code format: "3*BRG001" → qty=3', async () => {
    const user = userEvent.setup();
    renderWithProviders(<PosGrid />);

    const input = screen.getByPlaceholderText(/kode\/barcode/i);
    await user.type(input, '3*BRG001');
    await user.keyboard('{Enter}');

    await waitFor(() => {
      expect(usePosStore.getState().items[0]?.qty).toBe(3);
    });
  });

  it('clears barcode input after successful lookup', async () => {
    const user = userEvent.setup();
    renderWithProviders(<PosGrid />);

    const input = screen.getByPlaceholderText(/kode\/barcode/i);
    await user.type(input, 'BRG001');
    await user.keyboard('{Enter}');

    await waitFor(() => {
      expect(input).toHaveValue('');
    });
  });

  it('displays items from store', () => {
    usePosStore.getState().addItem({
      productId: 'p1', code: 'BRG001', name: 'Indomie Goreng',
      unit: 'DUS', sellPrice: 95000, costPrice: 85000, stockActual: 100,
    });
    renderWithProviders(<PosGrid />);
    expect(screen.getByText('Indomie Goreng')).toBeInTheDocument();
    expect(screen.getByText('BRG001')).toBeInTheDocument();
  });
});
