import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import ApAgingPage from '../page';
import { reportsService } from '@/services/reports.service';

jest.mock('@/services/reports.service', () => ({
  reportsService: {
    apAging: jest.fn().mockResolvedValue([]),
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
  usePathname: () => '/reports/ap-aging',
}));

describe('ApAgingPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders the page title', () => {
    render(<ApAgingPage />);
    expect(screen.getByText('Laporan Aging Hutang')).toBeInTheDocument();
  });

  it('shows the Tampilkan button', () => {
    render(<ApAgingPage />);
    expect(screen.getByRole('button', { name: /Tampilkan/i })).toBeInTheDocument();
  });

  it('fetches and displays aging data', async () => {
    (reportsService.apAging as jest.Mock).mockResolvedValue([
      {
        supplierName: 'Supplier XYZ',
        current: 1000000,
        days30: 500000,
        days60: 200000,
        days90: 100000,
        over90: 50000,
        total: 1850000,
      },
    ]);

    render(<ApAgingPage />);
    fireEvent.click(screen.getByRole('button', { name: /Tampilkan/i }));

    await waitFor(() => {
      expect(reportsService.apAging).toHaveBeenCalledWith('test-token');
    });

    await waitFor(() => {
      expect(screen.getByText('Supplier XYZ')).toBeInTheDocument();
    });
  });
});
