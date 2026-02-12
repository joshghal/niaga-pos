import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import ReceivablesPage from '../page';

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
    getOutstandingAr: jest.fn().mockResolvedValue({
      data: [
        {
          id: 'sale-1',
          invoiceNumber: 'INV-001',
          date: '2026-01-15',
          total: '100000',
          paid: '50000',
          remaining: '50000',
          dueDate: '2026-02-15',
          customer: { code: 'C001', name: 'Customer A' },
        },
      ],
      meta: { total: 1, page: 1, limit: 100, totalPages: 1 },
    }),
    payReceivable: jest.fn().mockResolvedValue({
      data: { id: 'payment-1', receiptNumber: 'KP-001', amount: '50000' },
      isFullyPaid: true,
    }),
  },
}));

jest.mock('@/services/customers.service', () => ({
  customersService: {
    getCustomers: jest.fn().mockResolvedValue({
      data: [{ id: 'cust-1', code: 'C001', name: 'Customer A' }],
      meta: { total: 1 },
    }),
  },
}));

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
  usePathname: () => '/receivables',
}));

describe('ReceivablesPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders the page and loads outstanding receivables', async () => {
    render(<ReceivablesPage />);
    expect(screen.getByText('Piutang (Accounts Receivable)')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('INV-001')).toBeInTheDocument();
      expect(screen.getByText('Customer A')).toBeInTheDocument();
    });
  });

  it('displays total outstanding amount', async () => {
    render(<ReceivablesPage />);

    await waitFor(() => {
      expect(screen.getByText(/Total Piutang Belum Lunas:/)).toBeInTheDocument();
      // Value appears in both table cell and summary total
      expect(screen.getAllByText('Rp 50.000').length).toBeGreaterThanOrEqual(1);
    });
  });

  it('opens payment dialog and processes payment', async () => {
    const { paymentsService } = require('@/services/payments.service');

    render(<ReceivablesPage />);

    await waitFor(() => {
      expect(screen.getByText('INV-001')).toBeInTheDocument();
    });

    // Click Bayar button (exact match to avoid "Bayar Multi")
    const payButton = screen.getByRole('button', { name: /^bayar$/i });
    await userEvent.click(payButton);

    await waitFor(() => {
      expect(screen.getByText('Pembayaran Piutang')).toBeInTheDocument();
    });

    // Payment amount should be pre-filled with remaining amount
    const amountInput = screen.getByPlaceholderText('0');
    expect(amountInput).toHaveValue(50000);

    // Submit payment - find dialog and click button within it using fireEvent
    const dialog = screen.getByRole('dialog');
    const submitButton = within(dialog).getByRole('button', { name: /^bayar$/i });
    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(paymentsService.payReceivable).toHaveBeenCalledWith(
        expect.objectContaining({
          saleHeaderId: 'sale-1',
          amount: 50000,
        }),
        'test-token'
      );
    });

    expect(toast.success).toHaveBeenCalledWith('Piutang lunas');
  });

  it('renders Bayar Multi button', async () => {
    render(<ReceivablesPage />);
    await waitFor(() => {
      expect(screen.getByText('INV-001')).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /bayar multi/i })).toBeInTheDocument();
  });

  it('renders Lunaskan Semua button', async () => {
    render(<ReceivablesPage />);
    await waitFor(() => {
      expect(screen.getByText('INV-001')).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /lunaskan semua/i })).toBeInTheDocument();
  });

  // P0-8: Payment method dropdown
  it('should render payment method select in payment dialog', async () => {
    render(<ReceivablesPage />);

    await waitFor(() => {
      expect(screen.getByText('INV-001')).toBeInTheDocument();
    });

    // Open payment dialog (exact match to avoid "Bayar Multi")
    const payButton = screen.getByRole('button', { name: /^bayar$/i });
    await userEvent.click(payButton);

    await waitFor(() => {
      expect(screen.getByText('Pembayaran Piutang')).toBeInTheDocument();
    });

    // Payment method select should exist
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Metode Pembayaran')).toBeInTheDocument();
  });
});
