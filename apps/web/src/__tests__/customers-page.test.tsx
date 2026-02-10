import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import CustomersPage from '@/app/(dashboard)/customers/page';
import { customersService } from '@/services/customers.service';
import { categoriesService } from '@/services/categories.service';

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
    isBranch: false,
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
    isBranch: true,
  },
];

describe('CustomersPage', () => {
  beforeEach(() => {
    (customersService.getCustomers as jest.Mock).mockResolvedValue({
      data: mockCustomers,
      meta: { total: 2, page: 1, limit: 20, totalPages: 1 },
    });
    (categoriesService.getCategories as jest.Mock).mockResolvedValue({
      data: [],
      meta: { total: 0, page: 1, limit: 100, totalPages: 0 },
    });
    (customersService.getTransactions as jest.Mock).mockResolvedValue({
      data: [],
      meta: { total: 0, page: 1, limit: 10, totalPages: 0 },
    });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('renders page with customers table', async () => {
    render(<CustomersPage />);

    expect(screen.getByText('Data Pelanggan')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('CUST001')).toBeInTheDocument();
      expect(screen.getByText('Pelanggan A')).toBeInTheDocument();
      expect(screen.getByText('Pelanggan B')).toBeInTheDocument();
    });
  });

  it('handles add mode transition', async () => {
    (customersService.createCustomer as jest.Mock).mockResolvedValue({ id: '3', code: 'CUST003' });

    render(<CustomersPage />);

    await waitFor(() => {
      expect(screen.getByText('Pelanggan A')).toBeInTheDocument();
    });

    // Click Tambah
    const addButton = screen.getByText('Tambah');
    fireEvent.click(addButton);

    // Form should be enabled
    const codeInput = screen.getByLabelText(/Kode Pelanggan/i) as HTMLInputElement;
    expect(codeInput.disabled).toBe(false);

    // Fill form
    fireEvent.change(codeInput, { target: { value: 'CUST003' } });
    fireEvent.change(screen.getByLabelText(/Nama Pelanggan/i), { target: { value: 'Pelanggan C' } });
    fireEvent.change(screen.getByLabelText(/Alamat/i), { target: { value: 'Jl. C' } });
    fireEvent.change(screen.getByLabelText(/Telepon/i), { target: { value: '081234' } });

    // Click Simpan
    const saveButton = screen.getByText('Simpan');
    fireEvent.click(saveButton);

    await waitFor(() => {
      expect(customersService.createCustomer).toHaveBeenCalledWith(
        expect.objectContaining({
          code: 'CUST003',
          name: 'Pelanggan C',
          address: 'Jl. C',
          phone: '081234',
        }),
        'test-token',
      );
    });
  });

  it('loads transaction history when customer is selected', async () => {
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
      meta: { total: 1, page: 1, limit: 10, totalPages: 1 },
    });

    render(<CustomersPage />);

    await waitFor(() => {
      expect(screen.getByText('Pelanggan A')).toBeInTheDocument();
    });

    // Click on row
    const row = screen.getByText('Pelanggan A').closest('tr');
    if (row) fireEvent.click(row);

    await waitFor(() => {
      expect(customersService.getTransactions).toHaveBeenCalledWith('1', expect.anything(), 'test-token');
    });
  });
});
