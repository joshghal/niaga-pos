import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import CashierSummaryPage from '../page';
import { reportsService } from '@/services/reports.service';

jest.mock('@/services/reports.service', () => ({
  reportsService: {
    cashierSummary: jest.fn().mockResolvedValue({
      salesToday: 0,
      returnsTotal: 0,
      expensesTotal: 0,
      depositsReceived: 0,
      expectedCash: 0,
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
  usePathname: () => '/reports/cashier-summary',
}));

describe('CashierSummaryPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders the page title', () => {
    render(<CashierSummaryPage />);
    expect(screen.getByText('Rangkuman Kasir')).toBeInTheDocument();
  });

  it('shows date picker and Tampilkan button', () => {
    render(<CashierSummaryPage />);
    expect(screen.getByText('Tanggal')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Tampilkan/i })).toBeInTheDocument();
  });

  it('fetches and displays summary cards', async () => {
    (reportsService.cashierSummary as jest.Mock).mockResolvedValue({
      salesToday: 5000000,
      returnsTotal: 200000,
      expensesTotal: 150000,
      depositsReceived: 3000000,
      expectedCash: 4650000,
    });

    render(<CashierSummaryPage />);
    fireEvent.click(screen.getByRole('button', { name: /Tampilkan/i }));

    await waitFor(() => {
      expect(reportsService.cashierSummary).toHaveBeenCalledWith({
        date: expect.any(String),
        token: 'test-token',
      });
    });

    await waitFor(() => {
      expect(screen.getByText('Penjualan Hari Ini')).toBeInTheDocument();
      expect(screen.getByText('Total Retur')).toBeInTheDocument();
      expect(screen.getByText('Kas Diharapkan')).toBeInTheDocument();
    });
  });
});
