import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import CashierDepositsPage from '../page';

jest.mock('@/services/finance.service', () => ({
  financeService: {
    getCashierDeposits: jest.fn().mockResolvedValue({
      data: [
        {
          id: '1',
          referenceNo: 'ST-260210001',
          depositDate: '2026-02-10',
          cashierName: 'Budi',
          amount: '1000000',
        },
      ],
    }),
    createCashierDeposit: jest.fn().mockResolvedValue({ referenceNo: 'ST-260210002' }),
  },
}));

jest.mock('@/hooks/use-auth', () => ({
  useAuthStore: jest.fn((selector) =>
    selector({ accessToken: 'test-token', user: { role: 'admin' }, isAuthenticated: true })
  ),
}));

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
  usePathname: () => '/deposits/cashier',
}));

describe('CashierDepositsPage', () => {
  it('renders cashier deposits list', async () => {
    render(<CashierDepositsPage />);

    await waitFor(() => {
      expect(screen.getByText('Setoran Kasir / Cashier Deposits')).toBeInTheDocument();
      expect(screen.getByText('ST-260210001')).toBeInTheDocument();
      expect(screen.getByText('Budi')).toBeInTheDocument();
    });
  });

  it('creates cashier deposit', async () => {
    const { financeService } = require('@/services/finance.service');
    render(<CashierDepositsPage />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /tambah/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /tambah/i }));

    await waitFor(() => {
      expect(screen.getByLabelText('Nama Kasir')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText('Nama Kasir'), { target: { value: 'Andi' } });
    fireEvent.change(screen.getByLabelText('Jumlah'), { target: { value: '500000' } });

    fireEvent.click(screen.getByRole('button', { name: 'Simpan' }));

    await waitFor(() => {
      expect(financeService.createCashierDeposit).toHaveBeenCalledWith({
        depositDate: expect.any(String),
        cashierName: 'Andi',
        amount: 500000,
      }, 'test-token');
    });
  });
});
