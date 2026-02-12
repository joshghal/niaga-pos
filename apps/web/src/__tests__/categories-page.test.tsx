import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import CategoriesPage from '@/app/(dashboard)/categories/page';
import { categoriesService } from '@/services/categories.service';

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
    name: 'Elektronik',
    description: 'Barang elektronik',
    _count: { products: 10, customers: 5 },
  },
  {
    id: 2,
    name: 'Makanan',
    description: 'Produk makanan',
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

  it('renders page with categories table', async () => {
    render(<CategoriesPage />);

    expect(screen.getByText('Data Kategori')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('Elektronik')).toBeInTheDocument();
      expect(screen.getByText('Makanan')).toBeInTheDocument();
    });
  });

  it('handles add and save category', async () => {
    (categoriesService.createCategory as jest.Mock).mockResolvedValue({ id: 3, name: 'Pakaian' });

    render(<CategoriesPage />);

    await waitFor(() => {
      expect(screen.getByText('Elektronik')).toBeInTheDocument();
    });

    // Click Tambah
    const addButton = screen.getByText('Tambah');
    fireEvent.click(addButton);

    // Fill form
    fireEvent.change(screen.getByLabelText(/Nama Kategori/i), { target: { value: 'Pakaian' } });
    fireEvent.change(screen.getByLabelText(/Keterangan/i), { target: { value: 'Produk pakaian' } });

    // Click Simpan
    const saveButton = screen.getByText('Simpan');
    fireEvent.click(saveButton);

    await waitFor(() => {
      expect(categoriesService.createCategory).toHaveBeenCalledWith(
        {
          name: 'Pakaian',
          description: 'Produk pakaian',
          parentId: null,
        },
        'test-token',
      );
    });
  });

  it('displays product count in grid and detail', async () => {
    render(<CategoriesPage />);

    await waitFor(() => {
      expect(screen.getByText('Elektronik')).toBeInTheDocument();
    });

    // Select category
    const row = screen.getByText('Elektronik').closest('tr');
    if (row) fireEvent.click(row);

    await waitFor(() => {
      expect(screen.getByText('10 barang')).toBeInTheDocument();
      expect(screen.getByText('5 pelanggan')).toBeInTheDocument();
    });
  });

  it('shows warning when deleting category with products', async () => {
    render(<CategoriesPage />);

    await waitFor(() => {
      expect(screen.getByText('Elektronik')).toBeInTheDocument();
    });

    // Select category
    const row = screen.getByText('Elektronik').closest('tr');
    if (row) fireEvent.click(row);

    await waitFor(() => {
      const codeInput = screen.getByLabelText(/Nama Kategori/i) as HTMLInputElement;
      expect(codeInput.value).toBe('Elektronik');
    });

    // Click Hapus
    const deleteButton = screen.getByText('Hapus');
    fireEvent.click(deleteButton);

    // Dialog should show warning
    await waitFor(() => {
      expect(screen.getByText(/Kategori ini memiliki 10 barang terkait/i)).toBeInTheDocument();
    });
  });
});
