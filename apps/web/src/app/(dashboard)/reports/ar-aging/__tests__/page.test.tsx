import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import ArAgingPage from '../page';
import { reportsService } from '@/services/reports.service';

jest.mock('@/services/reports.service', () => ({
  reportsService: {
    arAging: jest.fn().mockResolvedValue([]),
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
  usePathname: () => '/reports/ar-aging',
}));

describe('ArAgingPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders the page title', () => {
    render(<ArAgingPage />);
    expect(screen.getByText('Laporan Aging Piutang')).toBeInTheDocument();
  });

  it('shows the Tampilkan button', () => {
    render(<ArAgingPage />);
    expect(screen.getByRole('button', { name: /Tampilkan/i })).toBeInTheDocument();
  });

  it('fetches and displays aging data', async () => {
    (reportsService.arAging as jest.Mock).mockResolvedValue([
      {
        customerName: 'Toko ABC',
        current: 500000,
        days30: 300000,
        days60: 100000,
        days90: 50000,
        over90: 0,
        total: 950000,
      },
    ]);

    render(<ArAgingPage />);
    fireEvent.click(screen.getByRole('button', { name: /Tampilkan/i }));

    await waitFor(() => {
      expect(reportsService.arAging).toHaveBeenCalledWith('test-token');
    });

    await waitFor(() => {
      expect(screen.getByText('Toko ABC')).toBeInTheDocument();
    });
  });
});
