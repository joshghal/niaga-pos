import { render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import SuppliersPage from '../page';

jest.mock('sonner', () => ({
  toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() },
}));

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
  usePathname: () => '/suppliers',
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

jest.mock('@/services/suppliers.service', () => ({
  suppliersService: {
    getSuppliers: jest.fn().mockResolvedValue({
      data: [
        { id: 's1', code: 'S001', name: 'PT Supplier Jaya', address: 'Jl. Test', phone: '08123', contactPerson: 'Budi', outstandingAp: '500000' },
      ],
      meta: { total: 1, page: 1, limit: 50, totalPages: 1 },
    }),
    createSupplier: jest.fn(),
    updateSupplier: jest.fn(),
    deleteSupplier: jest.fn(),
    getPurchaseHistory: jest.fn().mockResolvedValue({ data: [] }),
  },
}));

describe('SuppliersPage', () => {
  beforeEach(() => jest.clearAllMocks());

  it('renders page title', async () => {
    render(<SuppliersPage />);
    expect(screen.getByText('Data Supplier')).toBeInTheDocument();
  });

  it('loads supplier data', async () => {
    render(<SuppliersPage />);
    await waitFor(() => {
      expect(screen.getByText('PT Supplier Jaya')).toBeInTheDocument();
      expect(screen.getByText('S001')).toBeInTheDocument();
    });
  });

  it('shows column headers', () => {
    render(<SuppliersPage />);
    expect(screen.getByText('Kode')).toBeInTheDocument();
    expect(screen.getByText('Nama')).toBeInTheDocument();
    expect(screen.getByText('Hutang')).toBeInTheDocument();
  });

  it('shows Tambah button in toolbar', () => {
    render(<SuppliersPage />);
    expect(screen.getByText('Tambah')).toBeInTheDocument();
  });
});
