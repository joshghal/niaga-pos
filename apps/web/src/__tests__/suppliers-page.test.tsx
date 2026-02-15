import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import SuppliersPage from '@/app/(dashboard)/suppliers/page';
import { suppliersService } from '@/services/suppliers.service';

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

jest.mock('@/services/suppliers.service', () => ({
  suppliersService: {
    getSuppliers: jest.fn(),
    getSupplier: jest.fn(),
    createSupplier: jest.fn(),
    updateSupplier: jest.fn(),
    deleteSupplier: jest.fn(),
    getPurchaseHistory: jest.fn(),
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
  usePathname: () => '/suppliers',
}));

const mockSuppliers = [
  {
    id: '1',
    code: 'SUP001',
    name: 'Supplier A',
    address: 'Jl. Supplier A',
    phone: '021123456',
    contactPerson: 'Budi',
    outstandingAp: '0',
    isActive: true,
  },
  {
    id: '2',
    code: 'SUP002',
    name: 'Supplier B',
    address: 'Jl. Supplier B',
    phone: '021654321',
    contactPerson: 'Andi',
    outstandingAp: '5000000',
    isActive: true,
  },
];

describe('SuppliersPage', () => {
  beforeEach(() => {
    (suppliersService.getSuppliers as jest.Mock).mockResolvedValue({
      data: mockSuppliers,
      meta: { total: 2, page: 1, limit: 50, totalPages: 1 },
    });
    (suppliersService.getPurchaseHistory as jest.Mock).mockResolvedValue({
      data: [],
      meta: { total: 0, page: 1, limit: 20, totalPages: 0 },
    });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('renders page with suppliers grid', async () => {
    render(<SuppliersPage />);

    expect(screen.getByText('Data Supplier')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('SUP001')).toBeInTheDocument();
      expect(screen.getByText('Supplier A')).toBeInTheDocument();
      expect(screen.getByText('Supplier B')).toBeInTheDocument();
    });

    // Column headers
    expect(screen.getAllByText('Kode').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Nama').length).toBeGreaterThan(0);
  });

  it('handles add and save', async () => {
    (suppliersService.createSupplier as jest.Mock).mockResolvedValue({ id: '3', code: 'SUP003' });

    render(<SuppliersPage />);

    await waitFor(() => {
      expect(screen.getByText('Supplier A')).toBeInTheDocument();
    });

    // Click Tambah
    fireEvent.click(screen.getByText('Tambah'));

    // Simpan and Batal should become active
    await waitFor(() => {
      expect(screen.getByText('Simpan')).not.toBeDisabled();
      expect(screen.getByText('Batal')).not.toBeDisabled();
    });
  });

  it('displays outstanding AP in grid', async () => {
    render(<SuppliersPage />);

    // outstandingAp is rendered via Number.toLocaleString('id-ID') for readOnly number columns
    await waitFor(() => {
      expect(screen.getByText('5.000.000')).toBeInTheDocument();
    });
  });
});
