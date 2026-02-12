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

jest.mock('@/services/suppliers.service', () => ({
  suppliersService: {
    getSuppliers: jest.fn().mockResolvedValue({
      data: [
        { id: 's1', code: 'S001', name: 'PT Supplier Jaya', address: 'Jl. Test', phone: '08123', contactPerson: 'Budi', outstandingAp: '500000' },
      ],
      meta: { total: 1, page: 1, limit: 20, totalPages: 1 },
    }),
    getSupplier: jest.fn(),
    createSupplier: jest.fn(),
    updateSupplier: jest.fn(),
    deleteSupplier: jest.fn(),
    getPurchaseHistory: jest.fn().mockResolvedValue({
      data: [
        { purchaseDate: '2026-01-10', invoiceNumber: 'PB-001', purchaseType: 'tunai', total: '1000000', settlement: 'lunas' },
      ],
    }),
  },
}));

describe('SuppliersPage', () => {
  beforeEach(() => jest.clearAllMocks());

  it('renders page title', async () => {
    render(<SuppliersPage />);
    expect(screen.getByText('Data Supplier')).toBeInTheDocument();
  });

  it('renders detail and purchase history tabs', async () => {
    render(<SuppliersPage />);
    expect(screen.getByText('Detail Supplier')).toBeInTheDocument();
    expect(screen.getByText(/Riwayat Pembelian/)).toBeInTheDocument();
  });

  it('loads supplier data', async () => {
    render(<SuppliersPage />);
    await waitFor(() => {
      expect(screen.getByText('PT Supplier Jaya')).toBeInTheDocument();
      expect(screen.getByText('S001')).toBeInTheDocument();
    });
  });
});
