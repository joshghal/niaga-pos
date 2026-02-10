import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import CommissionsPage from '../page';

jest.mock('@/services/finance.service', () => ({
  financeService: {
    getCommissions: jest.fn().mockResolvedValue({
      data: [
        {
          id: '1',
          referenceNo: 'KS-001',
          paymentDate: '2026-02-10',
          salesman: { name: 'Budi Santoso' },
          amount: '500000',
        },
      ],
    }),
    createCommission: jest.fn().mockResolvedValue({ referenceNo: 'KS-002' }),
  },
}));

jest.mock('@/services/salesman.service', () => ({
  salesmanService: {
    getSalesman: jest.fn().mockResolvedValue({
      data: [
        { id: 's1', code: 'S001', name: 'Budi Santoso' },
      ],
    }),
  },
}));

jest.mock('@/hooks/use-auth', () => ({
  useAuthStore: jest.fn((selector) =>
    selector({ accessToken: 'test-token', user: { role: 'admin' }, isAuthenticated: true })
  ),
}));

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
  usePathname: () => '/commissions',
}));

describe('CommissionsPage', () => {
  it('renders commissions list', async () => {
    render(<CommissionsPage />);

    await waitFor(() => {
      expect(screen.getByText('Komisi Salesman / Commission Payments')).toBeInTheDocument();
      expect(screen.getByText('KS-001')).toBeInTheDocument();
      expect(screen.getByText('Budi Santoso')).toBeInTheDocument();
    });
  });

  it('opens add dialog with salesman selector', async () => {
    render(<CommissionsPage />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /tambah/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /tambah/i }));

    await waitFor(() => {
      expect(screen.getByText('Tambah Pembayaran Komisi')).toBeInTheDocument();
      expect(screen.getByLabelText('Jumlah Komisi')).toBeInTheDocument();
    });
  });
});
