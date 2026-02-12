import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import StockCardPage from '../page';
import { reportsService } from '@/services/reports.service';

jest.mock('@/services/reports.service', () => ({
  reportsService: {
    stockCard: jest.fn().mockResolvedValue([]),
  },
}));

jest.mock('@/services/products.service', () => ({
  productsService: {
    getProducts: jest.fn().mockResolvedValue({
      data: [
        { id: 'p1', code: 'P001', name: 'Produk A' },
      ],
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
    }),
  },
}));

jest.mock('@/hooks/use-auth', () => {
  const state = {
    accessToken: 'test-token',
    user: { id: '1', uid: 'admin', fullName: 'Admin', role: 'admin' },
    isAuthenticated: true,
    hasRole: () => true,
  };
  return {
    useAuthStore: Object.assign(
      jest.fn((selector?: any) => (selector ? selector(state) : state)),
      { getState: () => state, setState: jest.fn(), subscribe: jest.fn() },
    ),
  };
});

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
  usePathname: () => '/reports/stock-card',
}));

describe('StockCardPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders the page title', () => {
    render(<StockCardPage />);
    expect(screen.getByText('Kartu Stok')).toBeInTheDocument();
  });

  it('shows the product selector and date filters', () => {
    render(<StockCardPage />);
    expect(screen.getByText('Pilih Barang')).toBeInTheDocument();
    expect(screen.getByText('Dari Tanggal')).toBeInTheDocument();
    expect(screen.getByText('Sampai')).toBeInTheDocument();
  });

  it('shows the Tampilkan button', () => {
    render(<StockCardPage />);
    expect(screen.getByRole('button', { name: /Tampilkan/i })).toBeInTheDocument();
  });
});
