import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import PayablesPage from '../page';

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
    getOutstandingAp: jest.fn().mockResolvedValue({
      data: [
        {
          id: 'purchase-1',
          invoiceNumber: 'PO-001',
          date: '2026-01-15',
          total: '200000',
          paid: '100000',
          remaining: '100000',
          dueDate: '2026-02-15',
          supplier: { code: 'S001', name: 'Supplier A' },
        },
      ],
      meta: { total: 1, page: 1, limit: 100, totalPages: 1 },
    }),
    payPayable: jest.fn().mockResolvedValue({
      data: { id: 'payment-1', receiptNumber: 'KH-001', amount: '100000' },
      isFullyPaid: true,
    }),
  },
}));

jest.mock('@/services/suppliers.service', () => ({
  suppliersService: {
    getSuppliers: jest.fn().mockResolvedValue({
      data: [{ id: 'sup-1', code: 'S001', name: 'Supplier A' }],
      meta: { total: 1 },
    }),
  },
}));

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
  usePathname: () => '/payables',
}));

describe('PayablesPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders the page and loads outstanding payables', async () => {
    render(<PayablesPage />);
    expect(screen.getByText('Hutang (Accounts Payable)')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('PO-001')).toBeInTheDocument();
      expect(screen.getByText('Supplier A')).toBeInTheDocument();
    });
  });

  it('displays total outstanding amount', async () => {
    render(<PayablesPage />);

    await waitFor(() => {
      expect(screen.getByText(/Total Hutang Belum Lunas:/)).toBeInTheDocument();
      // Value appears in both table cell and summary total
      expect(screen.getAllByText('Rp 100.000').length).toBeGreaterThanOrEqual(1);
    });
  });

  it('opens payment dialog and processes payment', async () => {
    const { paymentsService } = require('@/services/payments.service');

    render(<PayablesPage />);

    await waitFor(() => {
      expect(screen.getByText('PO-001')).toBeInTheDocument();
    });

    // Click Bayar button (exact match to avoid "Bayar Multi")
    const payButton = screen.getByRole('button', { name: /^bayar$/i });
    await userEvent.click(payButton);

    await waitFor(() => {
      expect(screen.getByText('Pembayaran Hutang')).toBeInTheDocument();
    });

    // Payment amount should be pre-filled with remaining amount
    const amountInput = screen.getByPlaceholderText('0');
    expect(amountInput).toHaveValue(100000);

    // Submit payment - find dialog and click button within it using fireEvent
    const dialog = screen.getByRole('dialog');
    const submitButton = within(dialog).getByRole('button', { name: /^bayar$/i });
    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(paymentsService.payPayable).toHaveBeenCalledWith(
        expect.objectContaining({
          purchaseHeaderId: 'purchase-1',
          amount: 100000,
        }),
        'test-token'
      );
    });

    expect(toast.success).toHaveBeenCalledWith('Hutang lunas');
  });

  it('renders Bayar Multi button', async () => {
    render(<PayablesPage />);
    await waitFor(() => {
      expect(screen.getByText('PO-001')).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /bayar multi/i })).toBeInTheDocument();
  });

  // P1-5: Payment method dropdown
  it('should render payment method select in payment dialog', async () => {
    render(<PayablesPage />);

    await waitFor(() => {
      expect(screen.getByText('PO-001')).toBeInTheDocument();
    });

    // Open payment dialog (exact match to avoid "Bayar Multi")
    const payButton = screen.getByRole('button', { name: /^bayar$/i });
    await userEvent.click(payButton);

    await waitFor(() => {
      expect(screen.getByText('Pembayaran Hutang')).toBeInTheDocument();
    });

    // Payment method select should exist
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Metode Pembayaran')).toBeInTheDocument();
  });
});
