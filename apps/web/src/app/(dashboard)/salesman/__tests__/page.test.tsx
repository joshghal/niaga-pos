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

jest.mock('@/services/salesman.service', () => ({
  salesmanService: {
    getSalesman: jest.fn().mockResolvedValue({
      data: [
        { id: 'sm1', code: '0001', name: 'John Doe', address: 'Jl. Test', phone: '08123', commissionRate: '2.5', isActive: true },
        { id: 'sm0', code: '0000', name: 'UMUM', address: '', phone: '', commissionRate: '0', isActive: true },
      ],
      meta: { total: 2, page: 1, limit: 50, totalPages: 1 },
    }),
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

  it('shows column headers', () => {
    render(<SalesmanPage />);
    expect(screen.getByText('Kode')).toBeInTheDocument();
    expect(screen.getByText('Nama')).toBeInTheDocument();
    expect(screen.getByText('Komisi%')).toBeInTheDocument();
  });

  it('shows Tambah button in toolbar', () => {
    render(<SalesmanPage />);
    expect(screen.getByText('Tambah')).toBeInTheDocument();
  });
});
