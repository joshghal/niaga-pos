import { render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import CustomersPage from '../page';

jest.mock('sonner', () => ({
  toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() },
}));

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
  usePathname: () => '/customers',
}));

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

jest.mock('@/services/customers.service', () => ({
  customersService: {
    getCustomers: jest.fn().mockResolvedValue({
      data: [
        {
          id: 'c1', code: 'C001', name: 'Toko Makmur', address: 'Jl. Test', phone: '08123',
          defaultDiscount: 5, outstandingAr: '100000', priceType: 1,
          creditLimit: '5000000', points: '250', depositBalance: '75000',
        },
      ],
      meta: { total: 1, page: 1, limit: 50, totalPages: 1 },
    }),
    createCustomer: jest.fn(),
    updateCustomer: jest.fn(),
    deleteCustomer: jest.fn(),
    getTransactions: jest.fn().mockResolvedValue({
      data: [],
      meta: { total: 0, page: 1, limit: 20, totalPages: 0 },
    }),
  },
}));

jest.mock('@/services/categories.service', () => ({
  categoriesService: {
    getCategories: jest.fn().mockResolvedValue({
      data: [],
      meta: { total: 0, page: 1, limit: 100, totalPages: 0 },
    }),
  },
}));

describe('CustomersPage', () => {
  beforeEach(() => jest.clearAllMocks());

  it('renders page title', async () => {
    render(<CustomersPage />);
    expect(screen.getByText('Data Pelanggan')).toBeInTheDocument();
  });

  it('shows column headers', async () => {
    render(<CustomersPage />);
    expect(screen.getByText('Poin')).toBeInTheDocument();
    expect(screen.getByText('Deposit')).toBeInTheDocument();
    expect(screen.getByText('Piutang')).toBeInTheDocument();
  });

  it('loads customer data', async () => {
    render(<CustomersPage />);
    await waitFor(() => {
      expect(screen.getByText('Toko Makmur')).toBeInTheDocument();
      expect(screen.getByText('C001')).toBeInTheDocument();
    });
  });

  it('shows Tambah button in toolbar', () => {
    render(<CustomersPage />);
    expect(screen.getByText('Tambah')).toBeInTheDocument();
  });
});
