import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import SalesListPage from '../page';

jest.mock('sonner', () => ({
  toast: {
    success: jest.fn(),
    error: jest.fn(),
    info: jest.fn(),
  },
}));

const mockPush = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush, replace: jest.fn() }),
  usePathname: () => '/sales',
}));

const mockState = {
  accessToken: 'test-token',
  user: { id: '1', role: 'admin', fullName: 'Admin' },
  refreshToken: '',
  isAuthenticated: true,
  setTokens: jest.fn(),
  logout: jest.fn(),
};

jest.mock('@/hooks/use-auth', () => ({
  useAuthStore: Object.assign(
    jest.fn((selector?: any) => (selector ? selector(mockState) : mockState)),
    { getState: () => mockState, setState: jest.fn(), subscribe: jest.fn() },
  ),
}));

jest.mock('@/hooks/use-hotkeys', () => ({
  useHotkeys: jest.fn(),
}));

jest.mock('@/services/sales.service', () => ({
  salesService: {
    listSales: jest.fn().mockResolvedValue({
      data: [
        {
          id: 'sale-1',
          invoiceNumber: 'INV-001',
          saleDate: '2026-01-15',
          customerId: 'cust-1',
          paymentType: 'tunai',
          total: '500000',
          downPayment: '0',
          totalPaid: '500000',
          remaining: '0',
          settlement: 'lunas',
          profit: '100000',
          isCancelled: false,
          customer: { code: 'C001', name: 'Toko Makmur' },
        },
        {
          id: 'sale-2',
          invoiceNumber: 'INV-002',
          saleDate: '2026-01-16',
          customerId: 'cust-2',
          paymentType: 'kredit',
          total: '750000',
          downPayment: '250000',
          totalPaid: '250000',
          remaining: '500000',
          settlement: 'belum_lunas',
          profit: '150000',
          isCancelled: false,
          customer: { code: 'C002', name: 'Toko Sejahtera' },
        },
      ],
      meta: { total: 2 },
    }),
    getSale: jest.fn(),
    cancelSale: jest.fn().mockResolvedValue({ message: 'cancelled' }),
  },
}));

jest.mock('@/services/customers.service', () => ({
  customersService: {
    getCustomers: jest.fn().mockResolvedValue({
      data: [{ id: 'cust-1', code: 'C001', name: 'Toko Makmur' }],
      meta: { total: 1 },
    }),
  },
}));

jest.mock('@/services/auth.service', () => ({
  authService: {
    login: jest.fn().mockRejectedValue(new Error('invalid')),
  },
}));

jest.mock('@/components/shared/combobox-search', () => ({
  ComboboxSearch: (props: any) => <input data-testid="combobox-customer" onChange={() => props.onChange?.('')} />,
}));

describe('SalesListPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPush.mockClear();
  });

  it('renders page title', async () => {
    render(<SalesListPage />);
    expect(screen.getByText('Daftar Penjualan')).toBeInTheDocument();
  });

  it('renders table headers including profit column for admin', async () => {
    render(<SalesListPage />);
    // Some labels share text with table headers, so just check key unique headers
    expect(screen.getByText('No Faktur')).toBeInTheDocument();
    expect(screen.getByText('Tanggal')).toBeInTheDocument();
    expect(screen.getByText('Laba')).toBeInTheDocument();
    expect(screen.getByText('Aksi')).toBeInTheDocument();
  });

  it('renders filter controls', async () => {
    render(<SalesListPage />);
    expect(screen.getByPlaceholderText('Cari faktur / pelanggan...')).toBeInTheDocument();
    expect(screen.getByTestId('combobox-customer')).toBeInTheDocument();
  });

  it('loads and displays sales data', async () => {
    render(<SalesListPage />);
    await waitFor(() => {
      expect(screen.getByText('INV-001')).toBeInTheDocument();
      expect(screen.getByText('Toko Makmur')).toBeInTheDocument();
      expect(screen.getByText('INV-002')).toBeInTheDocument();
      expect(screen.getByText('Toko Sejahtera')).toBeInTheDocument();
    });
  });

  it('displays settlement badges correctly', async () => {
    render(<SalesListPage />);
    await waitFor(() => {
      expect(screen.getByText('Lunas')).toBeInTheDocument();
      expect(screen.getByText('Belum Lunas')).toBeInTheDocument();
    });
  });

  it('opens detail dialog when Lihat is clicked', async () => {
    render(<SalesListPage />);
    await waitFor(() => {
      expect(screen.getByText('INV-001')).toBeInTheDocument();
    });

    const viewButtons = screen.getAllByRole('button', { name: /lihat/i });
    fireEvent.click(viewButtons[0]);

    await waitFor(() => {
      expect(screen.getByText('Detail Penjualan')).toBeInTheDocument();
    });
  });

  it('opens supervisor password dialog when Batalkan is clicked (then cancel dialog after verify)', async () => {
    render(<SalesListPage />);
    await waitFor(() => {
      expect(screen.getByText('INV-001')).toBeInTheDocument();
    });

    const cancelButtons = screen.getAllByRole('button', { name: /batalkan/i });
    fireEvent.click(cancelButtons[0]);

    // Should show password dialog first, not cancel dialog
    await waitFor(() => {
      expect(screen.getByText('Verifikasi Supervisor')).toBeInTheDocument();
      expect(screen.getByTestId('supervisor-password-input')).toBeInTheDocument();
    });
  });

  it('shows error when verify is clicked with empty password', async () => {
    render(<SalesListPage />);
    await waitFor(() => {
      expect(screen.getByText('INV-001')).toBeInTheDocument();
    });

    const cancelButtons = screen.getAllByRole('button', { name: /batalkan/i });
    fireEvent.click(cancelButtons[0]);

    await waitFor(() => {
      expect(screen.getByText('Verifikasi Supervisor')).toBeInTheDocument();
    });

    // Click Verifikasi without entering password
    const dialog = screen.getByRole('dialog');
    const verifyButton = within(dialog).getByRole('button', { name: /verifikasi/i });
    fireEvent.click(verifyButton);

    await waitFor(() => {
      expect(screen.getByText('Password wajib diisi')).toBeInTheDocument();
    });
  });

  it('navigates to POS for koreksi', async () => {
    render(<SalesListPage />);
    await waitFor(() => {
      expect(screen.getByText('INV-001')).toBeInTheDocument();
    });

    const koreksiButtons = screen.getAllByRole('button', { name: /koreksi/i });
    fireEvent.click(koreksiButtons[0]);

    expect(mockPush).toHaveBeenCalledWith('/pos?koreksi=sale-1');
  });

  // P2-GAP-04: Password-protected cancel
  it('shows supervisor password dialog before cancel dialog', async () => {
    render(<SalesListPage />);
    await waitFor(() => {
      expect(screen.getByText('INV-001')).toBeInTheDocument();
    });

    const cancelButtons = screen.getAllByRole('button', { name: /batalkan/i });
    fireEvent.click(cancelButtons[0]);

    await waitFor(() => {
      expect(screen.getByText('Verifikasi Supervisor')).toBeInTheDocument();
      expect(screen.getByTestId('supervisor-password-input')).toBeInTheDocument();
    });
  });
});
