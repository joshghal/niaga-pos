import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import PromotionsPage from '../page';

jest.mock('@/services/promotions.service', () => ({
  promotionsService: {
    getPromotions: jest.fn().mockResolvedValue({
      data: [
        {
          id: 'promo1',
          promoType: 'percentage_discount',
          discountPct: 10,
          fixedPrice: 0,
          buyQty: 0,
          getQty: 0,
          pointValue: 0,
          startDate: '2026-01-01',
          endDate: '2099-12-31',
          isActive: true,
          description: 'Test promo',
          product: { id: 'p1', code: 'BRG001', name: 'Barang A' },
          category: null,
        },
        {
          id: 'promo2',
          promoType: 'fixed_price',
          discountPct: 0,
          fixedPrice: 50000,
          buyQty: 0,
          getQty: 0,
          pointValue: 0,
          startDate: '2026-01-01',
          endDate: '2099-12-31',
          isActive: true,
          description: 'Test promo 2',
          product: { id: 'p2', code: 'BRG002', name: 'Barang B' },
          category: null,
        },
      ],
      meta: { total: 2, page: 1, limit: 20, totalPages: 1 },
    }),
    createPromotion: jest.fn().mockResolvedValue({
      id: 'promo3',
      promoType: 'percentage_discount',
    }),
    updatePromotion: jest.fn().mockResolvedValue({
      id: 'promo1',
      promoType: 'percentage_discount',
    }),
    deletePromotion: jest.fn().mockResolvedValue(undefined),
    bulkUpdatePromotions: jest.fn().mockResolvedValue({ count: 2 }),
  },
}));

jest.mock('@/services/products.service', () => ({
  productsService: {
    getProducts: jest.fn().mockResolvedValue({
      data: [{ id: 'p1', code: 'BRG001', name: 'Barang A' }],
    }),
  },
}));

jest.mock('@/hooks/use-auth', () => {
  const state = { accessToken: 'test-token', user: { role: 'admin' }, isAuthenticated: true };
  return {
    useAuthStore: Object.assign(
      jest.fn((selector?: any) => (selector ? selector(state) : state)),
      { getState: () => state, setState: jest.fn(), subscribe: jest.fn() },
    ),
  };
});

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
  usePathname: () => '/promotions',
}));

describe('PromotionsPage', () => {
  it('renders page title and toolbar', async () => {
    render(<PromotionsPage />);

    await waitFor(() => {
      expect(screen.getByText('Promosi')).toBeInTheDocument();
    });
  });

  it('displays promotions data table', async () => {
    render(<PromotionsPage />);

    await waitFor(() => {
      expect(screen.getByText('Tipe')).toBeInTheDocument();
      expect(screen.getByText('Nilai')).toBeInTheDocument();
      expect(screen.getByText('Status')).toBeInTheDocument();
    });
  });

  it('displays promo type labels', async () => {
    render(<PromotionsPage />);

    await waitFor(() => {
      expect(screen.getByText('Diskon %')).toBeInTheDocument();
    });
  });

  it('renders promo detail form', async () => {
    render(<PromotionsPage />);

    await waitFor(() => {
      expect(screen.getByText('Detail Promosi')).toBeInTheDocument();
      expect(screen.getByText('Tipe Promosi *')).toBeInTheDocument();
    });
  });

  it('renders checkboxes for bulk selection', async () => {
    render(<PromotionsPage />);

    await waitFor(() => {
      // Select-all checkbox in header + per-row checkboxes
      const checkboxes = screen.getAllByRole('checkbox');
      // 1 select-all + 2 row checkboxes = 3
      expect(checkboxes.length).toBeGreaterThanOrEqual(3);
    });
  });

  it('shows bulk action bar when items are selected', async () => {
    render(<PromotionsPage />);

    await waitFor(() => {
      expect(screen.getAllByRole('checkbox').length).toBeGreaterThanOrEqual(3);
    });

    // Click the select-all checkbox
    const selectAll = screen.getByLabelText('Pilih semua');
    fireEvent.click(selectAll);

    await waitFor(() => {
      expect(screen.getByText('2 promosi dipilih')).toBeInTheDocument();
      expect(screen.getByText('Terapkan ke Terpilih')).toBeInTheDocument();
    });
  });

  it('shows bulk update dialog when Terapkan ke Terpilih clicked', async () => {
    render(<PromotionsPage />);

    await waitFor(() => {
      expect(screen.getAllByRole('checkbox').length).toBeGreaterThanOrEqual(3);
    });

    // Select all
    fireEvent.click(screen.getByLabelText('Pilih semua'));

    await waitFor(() => {
      expect(screen.getByText('Terapkan ke Terpilih')).toBeInTheDocument();
    });

    // Open bulk dialog
    fireEvent.click(screen.getByText('Terapkan ke Terpilih'));

    await waitFor(() => {
      expect(screen.getByText('Update Massal')).toBeInTheDocument();
      expect(screen.getByLabelText('Diskon (%)')).toBeInTheDocument();
      expect(screen.getByLabelText('Status Aktif')).toBeInTheDocument();
      expect(screen.getByLabelText('Tanggal Mulai')).toBeInTheDocument();
      expect(screen.getByLabelText('Tanggal Akhir')).toBeInTheDocument();
      expect(screen.getByLabelText('Keterangan')).toBeInTheDocument();
    });
  });

  it('calls bulkUpdatePromotions when bulk update submitted', async () => {
    const { promotionsService } = require('@/services/promotions.service');

    render(<PromotionsPage />);

    await waitFor(() => {
      expect(screen.getAllByRole('checkbox').length).toBeGreaterThanOrEqual(3);
    });

    // Select all
    fireEvent.click(screen.getByLabelText('Pilih semua'));

    await waitFor(() => {
      expect(screen.getByText('Terapkan ke Terpilih')).toBeInTheDocument();
    });

    // Open bulk dialog
    fireEvent.click(screen.getByText('Terapkan ke Terpilih'));

    await waitFor(() => {
      expect(screen.getByText('Update Massal')).toBeInTheDocument();
    });

    // Enable discountPct field
    const discountCheckbox = screen.getByLabelText('Diskon (%)');
    fireEvent.click(discountCheckbox);

    // Click Terapkan button
    const applyButtons = screen.getAllByText('Terapkan');
    const dialogApplyBtn = applyButtons[applyButtons.length - 1];
    fireEvent.click(dialogApplyBtn);

    await waitFor(() => {
      expect(promotionsService.bulkUpdatePromotions).toHaveBeenCalledWith(
        expect.arrayContaining(['promo1', 'promo2']),
        expect.objectContaining({ discountPct: 0 }),
        'test-token',
      );
    });
  });

  it('clears selection when Batal clicked in bulk bar', async () => {
    render(<PromotionsPage />);

    await waitFor(() => {
      expect(screen.getAllByRole('checkbox').length).toBeGreaterThanOrEqual(3);
    });

    // Select all
    fireEvent.click(screen.getByLabelText('Pilih semua'));

    await waitFor(() => {
      expect(screen.getByText('2 promosi dipilih')).toBeInTheDocument();
    });

    // Click Batal in bulk action bar (the one in the bulk bar, not the toolbar)
    const batalButtons = screen.getAllByText('Batal');
    // The bulk bar Batal button
    const bulkBatalBtn = batalButtons.find((btn) =>
      btn.closest('.bg-muted'),
    );
    if (bulkBatalBtn) {
      fireEvent.click(bulkBatalBtn);
    }

    await waitFor(() => {
      expect(screen.queryByText('2 promosi dipilih')).not.toBeInTheDocument();
    });
  });
});
