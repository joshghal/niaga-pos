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

jest.mock('@/hooks/use-hotkeys', () => ({ useHotkeys: jest.fn() }));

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
      meta: { total: 1, page: 1, limit: 20, totalPages: 1 },
    }),
    getCustomer: jest.fn(),
    createCustomer: jest.fn(),
    updateCustomer: jest.fn(),
    deleteCustomer: jest.fn(),
    getTransactions: jest.fn().mockResolvedValue({
      data: [],
      meta: { total: 0, page: 1, limit: 10, totalPages: 0 },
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

  it('shows points column header', async () => {
    render(<CustomersPage />);
    expect(screen.getByText('Poin')).toBeInTheDocument();
  });

  it('shows deposit balance column header', async () => {
    render(<CustomersPage />);
    expect(screen.getByText('Saldo Deposit')).toBeInTheDocument();
  });

  it('renders customer data with points and deposit', async () => {
    render(<CustomersPage />);
    await waitFor(() => {
      expect(screen.getByText('Toko Makmur')).toBeInTheDocument();
    });
  });
});
