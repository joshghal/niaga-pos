import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import CustomersPage from '@/app/(dashboard)/customers/page';
import { customersService } from '@/services/customers.service';
import { categoriesService } from '@/services/categories.service';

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

jest.mock('@/services/customers.service', () => ({
  customersService: {
    getCustomers: jest.fn(),
    getCustomer: jest.fn(),
    createCustomer: jest.fn(),
    updateCustomer: jest.fn(),
    deleteCustomer: jest.fn(),
    getTransactions: jest.fn(),
  },
}));

jest.mock('@/services/categories.service', () => ({
  categoriesService: {
    getCategories: jest.fn(),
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
  usePathname: () => '/customers',
}));

const mockCustomers = [
  {
    id: '1',
    code: 'CUST001',
    name: 'Pelanggan A',
    address: 'Jl. Pelanggan A',
    phone: '08123456789',
    priceType: 1,
    defaultDiscount: 5,
    creditLimit: '10000000',
    outstandingAr: '0',
    points: '0',
    depositBalance: '0',
    isBranch: false,
    excludePoints: false,
    categoryId: null,
    category: null,
  },
  {
    id: '2',
    code: 'CUST002',
    name: 'Pelanggan B',
    address: 'Jl. Pelanggan B',
    phone: '08198765432',
    priceType: 2,
    defaultDiscount: 10,
    creditLimit: '5000000',
    outstandingAr: '1000000',
    points: '50',
    depositBalance: '0',
    isBranch: true,
    excludePoints: false,
    categoryId: null,
    category: null,
  },
];

describe('CustomersPage', () => {
  beforeEach(() => {
    (customersService.getCustomers as jest.Mock).mockResolvedValue({
      data: mockCustomers,
      meta: { total: 2, page: 1, limit: 50, totalPages: 1 },
    });
    (categoriesService.getCategories as jest.Mock).mockResolvedValue({
      data: [],
      meta: { total: 0, page: 1, limit: 100, totalPages: 0 },
    });
    (customersService.getTransactions as jest.Mock).mockResolvedValue({
      data: [],
      meta: { total: 0, page: 1, limit: 20, totalPages: 0 },
    });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('renders page with customer grid', async () => {
    render(<CustomersPage />);

    expect(screen.getByText('Data Pelanggan')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('CUST001')).toBeInTheDocument();
      expect(screen.getByText('Pelanggan A')).toBeInTheDocument();
      expect(screen.getByText('Pelanggan B')).toBeInTheDocument();
    });

    // Column headers from SpreadsheetGrid
    expect(screen.getAllByText('Kode').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Nama').length).toBeGreaterThan(0);
  });

  it('handles add mode', async () => {
    render(<CustomersPage />);

    await waitFor(() => {
      expect(screen.getByText('Pelanggan A')).toBeInTheDocument();
    });

    // Click Tambah from CRUDToolbar
    const addButton = screen.getByText('Tambah');
    fireEvent.click(addButton);

    // Simpan and Batal should become active (not disabled)
    await waitFor(() => {
      const saveButton = screen.getByText('Simpan');
      expect(saveButton).not.toBeDisabled();
      const cancelButton = screen.getByText('Batal');
      expect(cancelButton).not.toBeDisabled();
    });
  });

  it('loads transactions when customer selected and panel open', async () => {
    const mockTransactions = [
      {
        id: 't1',
        invoiceNumber: 'INV001',
        saleDate: '2024-01-01',
        total: '100000',
        paymentType: 'tunai',
        settlement: 'lunas',
      },
    ];

    (customersService.getTransactions as jest.Mock).mockResolvedValue({
      data: mockTransactions,
      meta: { total: 1, page: 1, limit: 20, totalPages: 1 },
    });

    render(<CustomersPage />);

    await waitFor(() => {
      expect(screen.getByText('Pelanggan A')).toBeInTheDocument();
    });

    // Click on row (divs, not tr) to select customer
    const cell = screen.getByText('Pelanggan A');
    const row = cell.closest('div[class*="cursor-pointer"]');
    if (row) fireEvent.click(row);

    // Open transaction panel
    const txButton = screen.getByText('Transaksi');
    fireEvent.click(txButton);

    await waitFor(() => {
      expect(customersService.getTransactions).toHaveBeenCalledWith('1', expect.anything(), 'test-token');
    });
  });
});
