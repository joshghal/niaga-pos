import { render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import SalesmanPage from '../page';

jest.mock('sonner', () => ({
  toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() },
}));

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
  usePathname: () => '/salesman',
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

jest.mock('@/services/salesman.service', () => ({
  salesmanService: {
    getSalesman: jest.fn().mockResolvedValue({
      data: [
        { id: 'sm1', code: '0001', name: 'John Doe', address: 'Jl. Test', phone: '08123', commissionRate: '2.5', isActive: true },
        { id: 'sm0', code: '0000', name: 'UMUM', address: '', phone: '', commissionRate: '0', isActive: true },
      ],
      meta: { total: 2, page: 1, limit: 20, totalPages: 1 },
    }),
    getSalesmanById: jest.fn(),
    createSalesman: jest.fn(),
    updateSalesman: jest.fn(),
    deleteSalesman: jest.fn(),
    getCommissionSummary: jest.fn().mockResolvedValue({
      salesmanId: 'sm1',
      totalSales: 5000000,
      totalCommission: 125000,
      totalPaid: 100000,
      remaining: 25000,
    }),
  },
}));

describe('SalesmanPage', () => {
  beforeEach(() => jest.clearAllMocks());

  it('renders page title', async () => {
    render(<SalesmanPage />);
    expect(screen.getByText('Data Salesman')).toBeInTheDocument();
  });

  it('loads salesman data', async () => {
    render(<SalesmanPage />);
    await waitFor(() => {
      expect(screen.getByText('John Doe')).toBeInTheDocument();
      expect(screen.getByText('UMUM')).toBeInTheDocument();
    });
  });

  it('shows commission rate column', async () => {
    render(<SalesmanPage />);
    expect(screen.getByText('Komisi (%)')).toBeInTheDocument();
  });
});
