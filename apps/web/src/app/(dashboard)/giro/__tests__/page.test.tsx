import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import GiroPage from '../page';

jest.mock('sonner', () => ({
  toast: {
    success: jest.fn(),
    error: jest.fn(),
  },
}));

jest.mock('@/hooks/use-auth', () => {
  const state = { accessToken: 'test-token', user: { role: 'admin' }, isAuthenticated: true };
  return {
    useAuthStore: Object.assign(
      jest.fn((selector?: any) => (selector ? selector(state) : state)),
      { getState: () => state, setState: jest.fn(), subscribe: jest.fn() },
    ),
  };
});

jest.mock('@/services/payments.service', () => ({
  paymentsService: {
    getGirosReceivable: jest.fn().mockResolvedValue({
      data: [
        {
          id: 'giro-1',
          giroNumber: 'GR-001',
          bankName: 'BCA',
          amount: '50000',
          issueDate: '2026-01-10',
          dueDate: '2026-02-10',
          status: 'belum_cair',
          saleHeaderId: 'sale-1',
        },
        {
          id: 'giro-2',
          giroNumber: 'GR-002',
          bankName: 'Mandiri',
          amount: '75000',
          issueDate: '2026-01-15',
          dueDate: '2026-02-15',
          status: 'cair',
          saleHeaderId: 'sale-2',
        },
      ],
      meta: { total: 2, page: 1, limit: 100, totalPages: 1 },
    }),
    getGirosPayable: jest.fn().mockResolvedValue({
      data: [
        {
          id: 'giro-3',
          giroNumber: 'GP-001',
          bankName: 'BRI',
          amount: '100000',
          issueDate: '2026-01-20',
          dueDate: '2026-02-20',
          status: 'belum_cair',
          purchaseHeaderId: 'purchase-1',
        },
      ],
      meta: { total: 1, page: 1, limit: 100, totalPages: 1 },
    }),
    clearGiroReceivable: jest.fn().mockResolvedValue({}),
    bounceGiroReceivable: jest.fn().mockResolvedValue({}),
    clearGiroPayable: jest.fn().mockResolvedValue({}),
    bounceGiroPayable: jest.fn().mockResolvedValue({}),
  },
}));

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
  usePathname: () => '/giro',
}));

// Mock window.confirm
global.confirm = jest.fn(() => true);

describe('GiroPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders the page with receivable giros by default', async () => {
    render(<GiroPage />);
    expect(screen.getByText('Manajemen Giro')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /giro piutang/i })).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('GR-001')).toBeInTheDocument();
      expect(screen.getByText('BCA')).toBeInTheDocument();
    });
  });

  it('switches to payable giros tab', async () => {
    render(<GiroPage />);

    const payableTab = screen.getByRole('tab', { name: /giro hutang/i });
    await userEvent.click(payableTab);

    await waitFor(() => {
      expect(screen.getByText('GP-001')).toBeInTheDocument();
      expect(screen.getByText('BRI')).toBeInTheDocument();
    });
  });

  it('displays status badges correctly', async () => {
    render(<GiroPage />);

    await waitFor(() => {
      expect(screen.getByText('Belum Cair')).toBeInTheDocument();
      expect(screen.getByText('Cair')).toBeInTheDocument();
    });
  });

  it('clears a giro successfully', async () => {
    const { paymentsService } = require('@/services/payments.service');

    render(<GiroPage />);

    await waitFor(() => {
      expect(screen.getByText('GR-001')).toBeInTheDocument();
    });

    const clearButtons = screen.getAllByRole('button', { name: /cairkan/i });
    await userEvent.click(clearButtons[0]);

    await waitFor(() => {
      expect(paymentsService.clearGiroReceivable).toHaveBeenCalledWith('giro-1', 'test-token');
    });

    expect(toast.success).toHaveBeenCalledWith('Giro berhasil dicairkan');
  });

  it('bounces a giro with reason', async () => {
    const { paymentsService } = require('@/services/payments.service');

    render(<GiroPage />);

    await waitFor(() => {
      expect(screen.getByText('GR-001')).toBeInTheDocument();
    });

    // Click Tolak button
    const bounceButtons = screen.getAllByRole('button', { name: /tolak/i });
    await userEvent.click(bounceButtons[0]);

    await waitFor(() => {
      expect(screen.getByText('Tolak Giro')).toBeInTheDocument();
    });

    // Enter reason
    const reasonInput = screen.getByPlaceholderText('Masukkan alasan penolakan');
    await userEvent.type(reasonInput, 'Dana tidak cukup');

    // Submit - find dialog and click button within it using fireEvent
    const dialog = screen.getByRole('dialog');
    const submitButton = within(dialog).getByRole('button', { name: /^tolak$/i });
    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(paymentsService.bounceGiroReceivable).toHaveBeenCalledWith('giro-1', 'Dana tidak cukup', 'test-token');
    });

    expect(toast.success).toHaveBeenCalledWith('Giro ditolak');
  });
});
