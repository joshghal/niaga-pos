import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import FinanceReportPage from '../page';
import { reportsService } from '@/services/reports.service';

jest.mock('@/services/reports.service', () => ({
  reportsService: {
    collections: jest.fn().mockResolvedValue([]),
    cashierSettlement: jest.fn().mockResolvedValue([]),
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
  usePathname: () => '/reports/finance',
}));

describe('FinanceReportPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders report title and tabs', () => {
    render(<FinanceReportPage />);
    expect(screen.getByText('Laporan Keuangan')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Penagihan/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Setoran Kasir/i })).toBeInTheDocument();
  });

  it('fetches collections data', async () => {
    (reportsService.collections as jest.Mock).mockResolvedValue([
      {
        invoiceNumber: 'INV-001',
        saleDate: '2026-02-01',
        dueDate: '2026-03-01',
        customerName: 'Customer A',
        total: 1000000,
        paid: 500000,
        remaining: 500000,
      },
    ]);

    render(<FinanceReportPage />);

    fireEvent.click(screen.getByRole('button', { name: /Tampilkan/i }));

    await waitFor(() => {
      expect(reportsService.collections).toHaveBeenCalledWith({
        from: expect.any(String),
        to: expect.any(String),
        token: 'test-token',
      });
    });
  });

  it('verifies both tabs are present', () => {
    render(<FinanceReportPage />);
    expect(screen.getByRole('tab', { name: /Penagihan/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Setoran Kasir/i })).toBeInTheDocument();
  });
});
