import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import CustomerDepositsPage from '../page';

jest.mock('@/services/finance.service', () => ({
  financeService: {
    getCustomerDeposits: jest.fn().mockResolvedValue({
      data: [
        {
          id: '1',
          receiptNumber: 'DP-001',
          depositDate: '2026-02-10',
          creditAmount: '500000',
          debitAmount: '0',
          notes: 'Deposit awal',
        },
      ],
      balance: 500000,
    }),
    createCustomerDeposit: jest.fn().mockResolvedValue({ receiptNumber: 'DP-002' }),
  },
}));

jest.mock('@/services/customers.service', () => ({
  customersService: {
    getCustomers: jest.fn().mockResolvedValue({
      data: [
        { id: 'c1', code: 'C001', name: 'Toko A' },
      ],
    }),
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

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
  usePathname: () => '/deposits/customer',
}));

describe('CustomerDepositsPage', () => {
  it('renders customer deposits page', async () => {
    render(<CustomerDepositsPage />);

    await waitFor(() => {
      expect(screen.getByText('Deposit Pelanggan / Customer Deposits')).toBeInTheDocument();
    });

    expect(screen.getByRole('combobox')).toBeInTheDocument();
  });
});
