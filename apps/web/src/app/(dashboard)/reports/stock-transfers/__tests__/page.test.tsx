import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import StockTransfersPage from '../page';
import { reportsService } from '@/services/reports.service';

jest.mock('@/services/reports.service', () => ({
  reportsService: {
    stockTransfers: jest.fn().mockResolvedValue([]),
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
  usePathname: () => '/reports/stock-transfers',
}));

describe('StockTransfersPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders the page title', () => {
    render(<StockTransfersPage />);
    expect(screen.getByText('Laporan Transfer Stok')).toBeInTheDocument();
  });

  it('shows view mode toggle buttons', () => {
    render(<StockTransfersPage />);
    expect(screen.getByTestId('view-summary')).toBeInTheDocument();
    expect(screen.getByTestId('view-detail')).toBeInTheDocument();
    expect(screen.getByTestId('view-by-product')).toBeInTheDocument();
  });

  it('fetches data with selected view mode', async () => {
    render(<StockTransfersPage />);

    // Switch to detail view
    fireEvent.click(screen.getByTestId('view-detail'));

    // Click Tampilkan
    fireEvent.click(screen.getByRole('button', { name: /Tampilkan/i }));

    await waitFor(() => {
      expect(reportsService.stockTransfers).toHaveBeenCalledWith(
        expect.objectContaining({ view: 'detail' }),
      );
    });
  });
});
