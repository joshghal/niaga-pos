import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import ExpensesPage from '../page';

jest.mock('@/services/finance.service', () => ({
  financeService: {
    getExpenses: jest.fn().mockResolvedValue({
      data: [
        {
          id: '1',
          expenseDate: '2026-02-10',
          description: 'Listrik',
          amount: '500000',
          category: 'Utilitas',
        },
      ],
    }),
    createExpense: jest.fn().mockResolvedValue({ id: '2' }),
    deleteExpense: jest.fn().mockResolvedValue({}),
  },
}));

jest.mock('@/hooks/use-auth', () => ({
  useAuthStore: jest.fn((selector) =>
    selector({ accessToken: 'test-token', user: { role: 'admin' }, isAuthenticated: true })
  ),
}));

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
  usePathname: () => '/expenses',
}));

describe('ExpensesPage', () => {
  it('renders expenses list', async () => {
    render(<ExpensesPage />);

    await waitFor(() => {
      expect(screen.getByText('Biaya Operasional / Expenses')).toBeInTheDocument();
      expect(screen.getByText('Listrik')).toBeInTheDocument();
      expect(screen.getByText(/Rp 500\.000/)).toBeInTheDocument();
    });
  });

  it('creates expense via dialog', async () => {
    const { financeService } = require('@/services/finance.service');
    render(<ExpensesPage />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /tambah/i })).toBeInTheDocument();
    });

    // Open dialog via toolbar
    const addButton = screen.getByRole('button', { name: /tambah/i });
    fireEvent.click(addButton);

    await waitFor(() => {
      expect(screen.getByLabelText('Keterangan')).toBeInTheDocument();
    });

    // Fill form
    fireEvent.change(screen.getByLabelText('Keterangan'), { target: { value: 'Internet' } });
    fireEvent.change(screen.getByLabelText('Jumlah'), { target: { value: '300000' } });
    fireEvent.change(screen.getByLabelText('Kategori'), { target: { value: 'Utilitas' } });

    // Submit
    fireEvent.click(screen.getByRole('button', { name: 'Simpan' }));

    await waitFor(() => {
      expect(financeService.createExpense).toHaveBeenCalledWith({
        expenseDate: expect.any(String),
        description: 'Internet',
        amount: 300000,
        category: 'Utilitas',
      }, 'test-token');
    });
  });
});
