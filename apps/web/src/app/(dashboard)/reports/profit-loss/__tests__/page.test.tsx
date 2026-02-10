import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { useRouter } from 'next/navigation';
import ProfitLossReportPage from '../page';
import { reportsService } from '@/services/reports.service';
import { useAuthStore } from '@/hooks/use-auth';

jest.mock('@/services/reports.service', () => ({
  reportsService: {
    profitLoss: jest.fn().mockResolvedValue([]),
  },
}));

jest.mock('@/hooks/use-auth');
jest.mock('next/navigation');

describe('ProfitLossReportPage', () => {
  const mockReplace = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    (useRouter as jest.Mock).mockReturnValue({
      replace: mockReplace,
      push: jest.fn(),
    });
  });

  it('redirects non-admin users to homepage', () => {
    (useAuthStore as unknown as jest.Mock).mockImplementation((selector) =>
      selector({
        accessToken: 'test-token',
        user: { id: '1', uid: 'kasir', fullName: 'Kasir', role: 'kasir' },
        isAuthenticated: true,
        hasRole: () => false,
      }),
    );

    render(<ProfitLossReportPage />);

    expect(screen.getByText('Akses Ditolak')).toBeInTheDocument();
    expect(mockReplace).toHaveBeenCalledWith('/');
  });

  it('renders report for admin users', () => {
    (useAuthStore as unknown as jest.Mock).mockImplementation((selector) =>
      selector({
        accessToken: 'test-token',
        user: { id: '1', uid: 'admin', fullName: 'Admin', role: 'admin' },
        isAuthenticated: true,
        hasRole: () => true,
      }),
    );

    render(<ProfitLossReportPage />);

    expect(screen.getByText('Laporan Laba Rugi')).toBeInTheDocument();
    expect(screen.queryByText('Akses Ditolak')).not.toBeInTheDocument();
  });

  it('fetches profit loss data for admin', async () => {
    (useAuthStore as unknown as jest.Mock).mockImplementation((selector) =>
      selector({
        accessToken: 'test-token',
        user: { id: '1', uid: 'admin', fullName: 'Admin', role: 'super_admin' },
        isAuthenticated: true,
        hasRole: () => true,
      }),
    );

    (reportsService.profitLoss as jest.Mock).mockResolvedValue([
      { category: 'Pendapatan Penjualan', amount: 10000000 },
      { category: 'Harga Pokok Penjualan', amount: -6000000 },
      { category: 'Biaya Operasional', amount: -2000000 },
    ]);

    render(<ProfitLossReportPage />);

    fireEvent.click(screen.getByRole('button', { name: /Tampilkan/i }));

    await waitFor(() => {
      expect(reportsService.profitLoss).toHaveBeenCalledWith({
        from: expect.any(String),
        to: expect.any(String),
        token: 'test-token',
      });
    });
  });
});
