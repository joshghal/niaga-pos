import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import SuppliersPage from '@/app/(dashboard)/suppliers/page';
import { suppliersService } from '@/services/suppliers.service';

jest.mock('@/services/suppliers.service', () => ({
  suppliersService: {
    getSuppliers: jest.fn(),
    getSupplier: jest.fn(),
    createSupplier: jest.fn(),
    updateSupplier: jest.fn(),
    deleteSupplier: jest.fn(),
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
      meta: { total: 2, page: 1, limit: 20, totalPages: 1 },
    });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('renders page with suppliers table', async () => {
    render(<SuppliersPage />);

    expect(screen.getByText('Data Supplier')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('SUP001')).toBeInTheDocument();
      expect(screen.getByText('Supplier A')).toBeInTheDocument();
      expect(screen.getByText('Supplier B')).toBeInTheDocument();
    });
  });

  it('handles add and save supplier', async () => {
    (suppliersService.createSupplier as jest.Mock).mockResolvedValue({ id: '3', code: 'SUP003' });

    render(<SuppliersPage />);

    await waitFor(() => {
      expect(screen.getByText('Supplier A')).toBeInTheDocument();
    });

    // Click Tambah
    const addButton = screen.getByText('Tambah');
    fireEvent.click(addButton);

    // Fill form
    fireEvent.change(screen.getByLabelText(/Kode Supplier/i), { target: { value: 'SUP003' } });
    fireEvent.change(screen.getByLabelText(/Nama Supplier/i), { target: { value: 'Supplier C' } });
    fireEvent.change(screen.getByLabelText(/Alamat/i), { target: { value: 'Jl. C' } });
    fireEvent.change(screen.getByLabelText(/Telepon/i), { target: { value: '021999' } });

    // Click Simpan
    const saveButton = screen.getByText('Simpan');
    fireEvent.click(saveButton);

    await waitFor(() => {
      expect(suppliersService.createSupplier).toHaveBeenCalledWith(
        expect.objectContaining({
          code: 'SUP003',
          name: 'Supplier C',
        }),
        'test-token',
      );
    });
  });

  it('displays outstanding AP in grid', async () => {
    render(<SuppliersPage />);

    await waitFor(() => {
      expect(screen.getByText('5.000.000')).toBeInTheDocument(); // Indonesian number format
    });
  });
});
