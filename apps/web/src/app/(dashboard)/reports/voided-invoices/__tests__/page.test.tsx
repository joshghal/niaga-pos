import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import VoidedInvoicesPage from '../page';
import { reportsService } from '@/services/reports.service';

jest.mock('@/services/reports.service', () => ({
  reportsService: {
    voidedInvoices: jest.fn().mockResolvedValue([]),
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
  usePathname: () => '/reports/voided-invoices',
}));

describe('VoidedInvoicesPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders the page title', () => {
    render(<VoidedInvoicesPage />);
    expect(screen.getByText('Laporan Faktur Batal (Voided)')).toBeInTheDocument();
  });

  it('shows date pickers and Tampilkan button', () => {
    render(<VoidedInvoicesPage />);
    expect(screen.getByRole('button', { name: /Tampilkan/i })).toBeInTheDocument();
  });

  it('fetches and displays voided invoice data', async () => {
    (reportsService.voidedInvoices as jest.Mock).mockResolvedValue([
      {
        cancellationNo: 'BTL-001',
        invoiceNumber: 'INV-123',
        customerName: 'Toko Sejahtera',
        saleDate: '2026-02-01',
        total: 500000,
        reason: 'Salah input',
        operator: 'Admin',
        cancelledAt: '2026-02-02',
      },
    ]);

    render(<VoidedInvoicesPage />);
    fireEvent.click(screen.getByRole('button', { name: /Tampilkan/i }));

    await waitFor(() => {
      expect(reportsService.voidedInvoices).toHaveBeenCalled();
    });

    await waitFor(() => {
      expect(screen.getByText('BTL-001')).toBeInTheDocument();
      expect(screen.getByText('INV-123')).toBeInTheDocument();
      expect(screen.getByText('Toko Sejahtera')).toBeInTheDocument();
      expect(screen.getByText('Salah input')).toBeInTheDocument();
    });
  });
});
