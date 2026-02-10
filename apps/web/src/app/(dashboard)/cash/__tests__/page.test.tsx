import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import CashPage from '../page';

jest.mock('@/services/finance.service', () => ({
  financeService: {
    getCash: jest.fn().mockResolvedValue({
      data: [
        {
          id: '1',
          transactionCode: 'KM-001',
          transactionDate: '2026-02-10',
          description: 'Modal awal',
          amount: '5000000',
          direction: 'masuk',
        },
        {
          id: '2',
          transactionCode: 'KK-001',
          transactionDate: '2026-02-10',
          description: 'Bayar listrik',
          amount: '500000',
          direction: 'keluar',
        },
      ],
      summary: { totalIn: 5000000, totalOut: 500000, balance: 4500000 },
    }),
    createCash: jest.fn().mockResolvedValue({ transactionCode: 'KM-002' }),
    deleteCash: jest.fn().mockResolvedValue({}),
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
  usePathname: () => '/cash',
}));

describe('CashPage', () => {
  it('renders cash book with transactions and summary', async () => {
    render(<CashPage />);

    await waitFor(() => {
      expect(screen.getByText('Kas / Cash Book')).toBeInTheDocument();
      expect(screen.getByText('KM-001')).toBeInTheDocument();
      expect(screen.getByText('Modal awal')).toBeInTheDocument();
    });

    // Check summary - values appear in both table and summary, so check count
    expect(screen.getAllByText(/Rp 5\.000\.000/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/Rp 500\.000/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/Rp 4\.500\.000/).length).toBeGreaterThanOrEqual(1);
  });

  it('F2 opens the add dialog', async () => {
    render(<CashPage />);

    await waitFor(() => {
      expect(screen.getByText('Kas / Cash Book')).toBeInTheDocument();
    });

    // Press F2
    fireEvent.keyDown(document, { key: 'F2' });

    await waitFor(() => {
      expect(screen.getByText('Tambah Transaksi Kas')).toBeInTheDocument();
    });
  });

  it('opens add dialog and creates cash transaction', async () => {
    const { financeService } = require('@/services/finance.service');
    render(<CashPage />);

    await waitFor(() => {
      expect(screen.getByText('Tambah Transaksi')).toBeInTheDocument();
    });

    // Open dialog
    fireEvent.click(screen.getByText('Tambah Transaksi'));

    await waitFor(() => {
      expect(screen.getByLabelText('Tanggal')).toBeInTheDocument();
    });

    // Fill form
    fireEvent.change(screen.getByLabelText('Jumlah'), { target: { value: '1000000' } });
    fireEvent.change(screen.getByLabelText('Keterangan'), { target: { value: 'Test kas masuk' } });

    // Submit
    fireEvent.click(screen.getByRole('button', { name: 'Simpan' }));

    await waitFor(() => {
      expect(financeService.createCash).toHaveBeenCalledWith({
        transactionDate: expect.any(String),
        direction: 'masuk',
        amount: 1000000,
        description: 'Test kas masuk',
      }, 'test-token');
    });
  });
});
