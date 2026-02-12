import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import AnnualProfitLossPage from '../page';
import { reportsService } from '@/services/reports.service';

jest.mock('@/services/reports.service', () => ({
  reportsService: {
    annualProfitLoss: jest.fn().mockResolvedValue([]),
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
  usePathname: () => '/reports/annual-profit-loss',
}));

describe('AnnualProfitLossPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders the page title', () => {
    render(<AnnualProfitLossPage />);
    expect(screen.getByText('Laba Rugi Tahunan')).toBeInTheDocument();
  });

  it('shows year picker and Tampilkan button', () => {
    render(<AnnualProfitLossPage />);
    expect(screen.getByTestId('year-picker')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Tampilkan/i })).toBeInTheDocument();
  });

  it('fetches and displays annual data with totals row', async () => {
    (reportsService.annualProfitLoss as jest.Mock).mockResolvedValue([
      { month: 1, sales: 1000000, purchases: 500000, expenses: 100000, grossProfit: 500000, netProfit: 400000 },
      { month: 2, sales: 1200000, purchases: 600000, expenses: 120000, grossProfit: 600000, netProfit: 480000 },
    ]);

    render(<AnnualProfitLossPage />);
    fireEvent.click(screen.getByRole('button', { name: /Tampilkan/i }));

    await waitFor(() => {
      expect(reportsService.annualProfitLoss).toHaveBeenCalled();
    });

    await waitFor(() => {
      expect(screen.getByText('Januari')).toBeInTheDocument();
      expect(screen.getByText('Februari')).toBeInTheDocument();
      expect(screen.getByText('TOTAL')).toBeInTheDocument();
    });
  });
});
