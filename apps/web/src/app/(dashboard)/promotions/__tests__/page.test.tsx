import { render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import PromotionsPage from '../page';

jest.mock('sonner', () => ({
  toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() },
}));

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
  usePathname: () => '/promotions',
}));

jest.mock('@/lib/hotkey-config', () => ({
  getHotkeyMap: () => ({
    add: 'F2', edit: 'F3', save: 'F4', delete: 'F5',
    cancel: 'F6', print: 'F7', export: 'F8', close: 'Escape',
  }),
  DEFAULT_HOTKEY_MAP: {
    add: 'F2', edit: 'F3', save: 'F4', delete: 'F5',
    cancel: 'F6', print: 'F7', export: 'F8', close: 'Escape',
  },
  saveHotkeyMap: jest.fn(),
}));

jest.mock('@/hooks/use-grid-hotkeys', () => ({
  useGridHotkeys: jest.fn(),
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
          startDate: '2026-01-01',
          endDate: '2099-12-31',
          isActive: true,
          description: 'Test promo',
          product: { id: 'p1', code: 'BRG001', name: 'Barang A' },
          category: null,
        },
      ],
      meta: { total: 1, page: 1, limit: 50, totalPages: 1 },
    }),
    createPromotion: jest.fn(),
    updatePromotion: jest.fn(),
    deletePromotion: jest.fn(),
    bulkUpdatePromotions: jest.fn(),
  },
}));

describe('PromotionsPage', () => {
  beforeEach(() => jest.clearAllMocks());

  it('renders page title', async () => {
    render(<PromotionsPage />);
    expect(screen.getByText('Promosi')).toBeInTheDocument();
  });

  it('displays promotions data', async () => {
    render(<PromotionsPage />);
    await waitFor(() => {
      expect(screen.getByText('Diskon %')).toBeInTheDocument();
    });
  });

  it('shows column headers', () => {
    render(<PromotionsPage />);
    expect(screen.getByText('Tipe')).toBeInTheDocument();
    expect(screen.getByText('Mulai')).toBeInTheDocument();
    expect(screen.getByText('Sampai')).toBeInTheDocument();
  });

  it('shows Tambah button in toolbar', () => {
    render(<PromotionsPage />);
    expect(screen.getByText('Tambah')).toBeInTheDocument();
  });
});
