import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import SalesmanPage from '@/app/(dashboard)/salesman/page';
import { salesmanService } from '@/services/salesman.service';

jest.mock('@/lib/hotkey-config', () => ({
  getHotkeyMap: () => ({
    add: 'F2', edit: 'F3', save: 'F4', delete: 'F5',
    cancel: 'F6', print: 'F7', export: 'F8', close: 'Escape',
  }),
  DEFAULT_HOTKEY_MAP: {
    add: 'F2', edit: 'F3', save: 'F4', delete: 'F5',
    cancel: 'F6', print: 'F7', export: 'F8', close: 'Escape',
  },
  saveHotkeyMap: jest.fn(),
}));

jest.mock('@/services/salesman.service', () => ({
  salesmanService: {
    getSalesman: jest.fn(),
    getSalesmanById: jest.fn(),
    createSalesman: jest.fn(),
    updateSalesman: jest.fn(),
    deleteSalesman: jest.fn(),
    getCommissionSummary: jest.fn(),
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
  usePathname: () => '/salesman',
}));

const mockSalesman = [
  {
    id: '1',
    code: '0000',
    name: 'UMUM',
    address: '',
    phone: '',
    commissionRate: '0',
    isActive: true,
  },
  {
    id: '2',
    code: 'SAL001',
    name: 'Sales A',
    address: 'Jl. Sales A',
    phone: '0811111111',
    commissionRate: '5',
    isActive: true,
  },
];

describe('SalesmanPage', () => {
  beforeEach(() => {
    (salesmanService.getSalesman as jest.Mock).mockResolvedValue({
      data: mockSalesman,
      meta: { total: 2, page: 1, limit: 50, totalPages: 1 },
    });
    (salesmanService.getCommissionSummary as jest.Mock).mockResolvedValue({
      totalSales: '0',
      totalCommission: '0',
      remaining: '0',
    });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('renders page with salesman grid', async () => {
    render(<SalesmanPage />);

    expect(screen.getByText('Data Salesman')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('UMUM')).toBeInTheDocument();
      expect(screen.getByText('Sales A')).toBeInTheDocument();
    });
  });

  it('handles add and save', async () => {
    (salesmanService.createSalesman as jest.Mock).mockResolvedValue({ id: '3', code: 'SAL002' });

    render(<SalesmanPage />);

    await waitFor(() => {
      expect(screen.getByText('Sales A')).toBeInTheDocument();
    });

    // Click Tambah
    fireEvent.click(screen.getByText('Tambah'));

    // Simpan and Batal should become active
    await waitFor(() => {
      expect(screen.getByText('Simpan')).not.toBeDisabled();
      expect(screen.getByText('Batal')).not.toBeDisabled();
    });
  });

  it('protects UMUM from deletion', async () => {
    render(<SalesmanPage />);

    await waitFor(() => {
      expect(screen.getByText('UMUM')).toBeInTheDocument();
    });

    // Select UMUM row — SpreadsheetGrid uses divs with cursor-pointer
    const cell = screen.getByText('UMUM');
    const row = cell.closest('div[class*="cursor-pointer"]');
    if (row) fireEvent.click(row);

    // Hapus button should be disabled because canDelete is false for UMUM (isUmum check)
    await waitFor(() => {
      const deleteButton = screen.getByText('Hapus');
      expect(deleteButton).toBeDisabled();
    });
  });

  it('displays UMUM warning in commission panel', async () => {
    render(<SalesmanPage />);

    await waitFor(() => {
      expect(screen.getByText('UMUM')).toBeInTheDocument();
    });

    // Select UMUM row
    const cell = screen.getByText('UMUM');
    const row = cell.closest('div[class*="cursor-pointer"]');
    if (row) fireEvent.click(row);

    // Open commission panel
    const commissionToggle = screen.getByText('Ringkasan Komisi');
    fireEvent.click(commissionToggle);

    await waitFor(() => {
      expect(screen.getByText(/Salesman UMUM \(0000\) tidak dapat dihapus/i)).toBeInTheDocument();
    });
  });
});
