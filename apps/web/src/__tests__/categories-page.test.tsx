import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import CategoriesPage from '@/app/(dashboard)/categories/page';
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

jest.mock('@/services/categories.service', () => ({
  categoriesService: {
    getCategories: jest.fn(),
    getCategory: jest.fn(),
    createCategory: jest.fn(),
    updateCategory: jest.fn(),
    deleteCategory: jest.fn(),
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
  usePathname: () => '/categories',
}));

const mockCategories = [
  {
    id: 1,
    code: 'KAT01',
    name: 'Elektronik',
    description: 'Barang elektronik',
    parentId: null,
    parent: null,
    _count: { products: 10, customers: 5 },
  },
  {
    id: 2,
    code: 'KAT02',
    name: 'Makanan',
    description: 'Produk makanan',
    parentId: null,
    parent: null,
    _count: { products: 25, customers: 3 },
  },
];

describe('CategoriesPage', () => {
  beforeEach(() => {
    (categoriesService.getCategories as jest.Mock).mockResolvedValue({
      data: mockCategories,
      meta: { total: 2, page: 1, limit: 20, totalPages: 1 },
    });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('renders page with categories grid', async () => {
    render(<CategoriesPage />);

    expect(screen.getByText('Data Kelompok Barang')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('Elektronik')).toBeInTheDocument();
      expect(screen.getByText('Makanan')).toBeInTheDocument();
    });

    // Column headers
    expect(screen.getAllByText('Kode').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Nama').length).toBeGreaterThan(0);
  });

  it('handles add and save', async () => {
    (categoriesService.createCategory as jest.Mock).mockResolvedValue({ id: 3, name: 'Pakaian' });

    render(<CategoriesPage />);

    await waitFor(() => {
      expect(screen.getByText('Elektronik')).toBeInTheDocument();
    });

    // Click Tambah
    fireEvent.click(screen.getByText('Tambah'));

    // Simpan and Batal should become active
    await waitFor(() => {
      expect(screen.getByText('Simpan')).not.toBeDisabled();
      expect(screen.getByText('Batal')).not.toBeDisabled();
    });
  });

  it('displays product count in grid', async () => {
    render(<CategoriesPage />);

    // productCount is a readOnly number column rendered via Number.toLocaleString('id-ID')
    await waitFor(() => {
      expect(screen.getByText('10')).toBeInTheDocument();
      expect(screen.getByText('25')).toBeInTheDocument();
    });
  });

  it('shows warning on delete of category with products', async () => {
    render(<CategoriesPage />);

    await waitFor(() => {
      expect(screen.getByText('Elektronik')).toBeInTheDocument();
    });

    // Select category row (div with cursor-pointer, not tr)
    const cell = screen.getByText('Elektronik');
    const row = cell.closest('div[class*="cursor-pointer"]');
    if (row) fireEvent.click(row);

    // Click Hapus from CRUDToolbar — this opens the delete dialog
    const deleteButton = screen.getByText('Hapus');
    fireEvent.click(deleteButton);

    // Dialog should show warning about related products
    await waitFor(() => {
      expect(screen.getByText(/Kelompok ini memiliki 10 barang terkait/i)).toBeInTheDocument();
    });
  });
});
