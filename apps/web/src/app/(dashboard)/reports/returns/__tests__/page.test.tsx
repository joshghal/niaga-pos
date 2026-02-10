import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import ReturnsReportPage from '../page';
import { reportsService } from '@/services/reports.service';

jest.mock('@/services/reports.service', () => ({
  reportsService: {
    returnsSales: jest.fn().mockResolvedValue([]),
    returnsPurchases: jest.fn().mockResolvedValue([]),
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
  usePathname: () => '/reports/returns',
}));

describe('ReturnsReportPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders report title and tabs', () => {
    render(<ReturnsReportPage />);
    expect(screen.getByText('Laporan Retur')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Retur Penjualan/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Retur Pembelian/i })).toBeInTheDocument();
  });

  it('shows sales return filters by default', () => {
    render(<ReturnsReportPage />);
    expect(screen.getByText('Per Pelanggan')).toBeInTheDocument();
    expect(screen.getByText('Per Barang')).toBeInTheDocument();
    expect(screen.getByText('Per Operator')).toBeInTheDocument();
  });

  it('fetches sales returns data', async () => {
    (reportsService.returnsSales as jest.Mock).mockResolvedValue([
      { key: 'C001', label: 'Customer A', count: 2, total: 100000 },
    ]);

    render(<ReturnsReportPage />);

    fireEvent.click(screen.getByRole('button', { name: /Tampilkan/i }));

    await waitFor(() => {
      expect(reportsService.returnsSales).toHaveBeenCalledWith({
        from: expect.any(String),
        to: expect.any(String),
        token: 'test-token',
        groupBy: 'customer',
      });
    });
  });

  it('verifies both tabs are present', () => {
    render(<ReturnsReportPage />);
    expect(screen.getByRole('tab', { name: /Retur Penjualan/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Retur Pembelian/i })).toBeInTheDocument();
  });
});
