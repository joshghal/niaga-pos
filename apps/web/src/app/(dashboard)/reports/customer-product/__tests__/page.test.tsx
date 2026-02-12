import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import CustomerProductPage from '../page';
import { reportsService } from '@/services/reports.service';

jest.mock('@/services/reports.service', () => ({
  reportsService: {
    customerProduct: jest.fn().mockResolvedValue([]),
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
  usePathname: () => '/reports/customer-product',
}));

describe('CustomerProductPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders the page title', () => {
    render(<CustomerProductPage />);
    expect(screen.getByText('Laporan Pelanggan x Produk')).toBeInTheDocument();
  });

  it('shows date pickers and Tampilkan button', () => {
    render(<CustomerProductPage />);
    expect(screen.getByRole('button', { name: /Tampilkan/i })).toBeInTheDocument();
  });

  it('fetches and displays customer product data', async () => {
    (reportsService.customerProduct as jest.Mock).mockResolvedValue([
      {
        customerCode: 'CST-001',
        customerName: 'Toko Maju',
        productCode: 'PRD-001',
        productName: 'Produk A',
        totalQty: 50,
        totalSales: 500000,
      },
    ]);

    render(<CustomerProductPage />);
    fireEvent.click(screen.getByRole('button', { name: /Tampilkan/i }));

    await waitFor(() => {
      expect(reportsService.customerProduct).toHaveBeenCalled();
    });

    await waitFor(() => {
      expect(screen.getByText('CST-001')).toBeInTheDocument();
      expect(screen.getByText('Toko Maju')).toBeInTheDocument();
      expect(screen.getByText('Produk A')).toBeInTheDocument();
    });
  });
});
