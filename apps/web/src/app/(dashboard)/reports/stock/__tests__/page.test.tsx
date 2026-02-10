import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import StockReportPage from '../page';
import { reportsService } from '@/services/reports.service';

jest.mock('@/services/reports.service', () => ({
  reportsService: {
    stockValuation: jest.fn().mockResolvedValue([]),
    adjustments: jest.fn().mockResolvedValue([]),
  },
}));

jest.mock('@/hooks/use-auth', () => {
  const state = {
    accessToken: 'test-token',
    user: { id: '1', uid: 'user', fullName: 'User', role: 'kasir' },
    isAuthenticated: true,
    hasRole: () => false,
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
  usePathname: () => '/reports/stock',
}));

describe('StockReportPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders report title and tabs', () => {
    render(<StockReportPage />);
    expect(screen.getByText('Laporan Stok')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Valuasi Stok/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Penyesuaian/i })).toBeInTheDocument();
  });

  it('fetches stock valuation data', async () => {
    (reportsService.stockValuation as jest.Mock).mockResolvedValue([
      {
        productCode: 'P001',
        productName: 'Product A',
        unit: 'pcs',
        stock: 100,
        avgCost: 5000,
        totalValue: 500000,
      },
    ]);

    render(<StockReportPage />);

    fireEvent.click(screen.getByRole('button', { name: /Tampilkan/i }));

    await waitFor(() => {
      expect(reportsService.stockValuation).toHaveBeenCalledWith({
        from: expect.any(String),
        to: expect.any(String),
        token: 'test-token',
      });
    });
  });

  it('verifies both tabs are present', () => {
    render(<StockReportPage />);
    expect(screen.getByRole('tab', { name: /Valuasi Stok/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Penyesuaian/i })).toBeInTheDocument();
  });
});
