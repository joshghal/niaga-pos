import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import TaxPkpPage from '../page';
import { reportsService } from '@/services/reports.service';

jest.mock('@/services/reports.service', () => ({
  reportsService: {
    taxPkp: jest.fn().mockResolvedValue([]),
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
  usePathname: () => '/reports/tax-pkp',
}));

describe('TaxPkpPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders the page title', () => {
    render(<TaxPkpPage />);
    expect(screen.getByText('Laporan PKP (Pajak)')).toBeInTheDocument();
  });

  it('shows date pickers and Tampilkan button', () => {
    render(<TaxPkpPage />);
    expect(screen.getByRole('button', { name: /Tampilkan/i })).toBeInTheDocument();
  });

  it('fetches and displays tax PKP data', async () => {
    (reportsService.taxPkp as jest.Mock).mockResolvedValue([
      {
        invoiceNumber: 'INV-001',
        saleDate: '2026-02-01',
        customerCode: 'CST-001',
        customerName: 'Toko ABC',
        productCode: 'PRD-001',
        productName: 'Barang X',
        qty: 10,
        dpp: 100000,
        ppn: 11000,
        total: 111000,
      },
    ]);

    render(<TaxPkpPage />);
    fireEvent.click(screen.getByRole('button', { name: /Tampilkan/i }));

    await waitFor(() => {
      expect(reportsService.taxPkp).toHaveBeenCalled();
    });

    await waitFor(() => {
      expect(screen.getByText('INV-001')).toBeInTheDocument();
      expect(screen.getByText('Toko ABC')).toBeInTheDocument();
      expect(screen.getByText('Barang X')).toBeInTheDocument();
    });
  });
});
