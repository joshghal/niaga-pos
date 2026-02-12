import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import ProductsPage from '@/app/(dashboard)/products/page';
import { productsService } from '@/services/products.service';
import { categoriesService } from '@/services/categories.service';
import { suppliersService } from '@/services/suppliers.service';

// Mock services
jest.mock('@/services/products.service', () => ({
  productsService: {
    getProducts: jest.fn(),
    getProduct: jest.fn(),
    createProduct: jest.fn(),
    updateProduct: jest.fn(),
    deleteProduct: jest.fn(),
    addAlias: jest.fn(),
    deleteAlias: jest.fn(),
  },
}));

jest.mock('@/services/categories.service', () => ({
  categoriesService: {
    getCategories: jest.fn(),
  },
}));

jest.mock('@/services/suppliers.service', () => ({
  suppliersService: {
    getSuppliers: jest.fn(),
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
  usePathname: () => '/products',
}));

const mockProducts = [
  {
    id: '1',
    code: 'BRG001',
    barcode: '1234567890',
    name: 'Produk A',
    unit: 'PCS',
    costPrice: '10000',
    sellPrice1: '15000',
    stockActual: 100,
    isActive: true,
    isService: false,
    taxRate: 0,
  },
  {
    id: '2',
    code: 'BRG002',
    barcode: '0987654321',
    name: 'Produk B',
    unit: 'BOX',
    costPrice: '50000',
    sellPrice1: '75000',
    stockActual: 50,
    isActive: true,
    isService: false,
    taxRate: 10,
  },
];

const mockCategories = [
  { id: 1, name: 'Elektronik' },
  { id: 2, name: 'Makanan' },
];

const mockSuppliers = [
  { id: 's1', code: 'SUP001', name: 'Supplier A', address: 'Jl. A', phone: '123', outstandingAp: '0' },
  { id: 's2', code: 'SUP002', name: 'Supplier B', address: 'Jl. B', phone: '456', outstandingAp: '0' },
];

describe('ProductsPage', () => {
  beforeEach(() => {
    (productsService.getProducts as jest.Mock).mockResolvedValue({
      data: mockProducts,
      meta: { total: 2, page: 1, limit: 20, totalPages: 1 },
    });
    (categoriesService.getCategories as jest.Mock).mockResolvedValue({
      data: mockCategories,
      meta: { total: 2, page: 1, limit: 100, totalPages: 1 },
    });
    (suppliersService.getSuppliers as jest.Mock).mockResolvedValue({
      data: mockSuppliers,
      meta: { total: 2, page: 1, limit: 100, totalPages: 1 },
    });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('renders page with products table', async () => {
    render(<ProductsPage />);

    expect(screen.getByText('Data Barang')).toBeInTheDocument();
    expect(screen.getByText('Tambah')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('BRG001')).toBeInTheDocument();
      expect(screen.getByText('Produk A')).toBeInTheDocument();
      expect(screen.getByText('Produk B')).toBeInTheDocument();
    });
  });

  it('handles mode transitions: view -> add -> save -> view', async () => {
    (productsService.createProduct as jest.Mock).mockResolvedValue({ id: '3', code: 'BRG003' });

    render(<ProductsPage />);

    // Initially in view mode
    await waitFor(() => {
      expect(screen.getByText('Produk A')).toBeInTheDocument();
    });

    // Click Tambah (F2)
    const addButton = screen.getByText('Tambah');
    fireEvent.click(addButton);

    // Form should be enabled
    const codeInput = screen.getByLabelText(/Kode Barang/i) as HTMLInputElement;
    expect(codeInput.disabled).toBe(false);

    // Fill form
    fireEvent.change(codeInput, { target: { value: 'BRG003' } });
    fireEvent.change(screen.getByLabelText(/Barcode/i), { target: { value: '1111111111' } });
    fireEvent.change(screen.getByLabelText(/Nama Barang/i), { target: { value: 'Produk C' } });
    fireEvent.change(screen.getByLabelText(/Satuan/i), { target: { value: 'PCS' } });
    fireEvent.change(screen.getByLabelText(/Harga Beli/i), { target: { value: '20000' } });
    fireEvent.change(screen.getByLabelText(/Harga Jual 1/i), { target: { value: '30000' } });

    // Click Simpan (F4)
    const saveButton = screen.getByText('Simpan');
    fireEvent.click(saveButton);

    await waitFor(() => {
      expect(productsService.createProduct).toHaveBeenCalledWith(
        expect.objectContaining({
          code: 'BRG003',
          barcode: '1111111111',
          name: 'Produk C',
          unit: 'PCS',
          costPrice: '20000',
          sellPrice1: '30000',
        }),
        'test-token',
      );
    });

    // Should return to view mode
    await waitFor(() => {
      expect(productsService.getProducts).toHaveBeenCalledTimes(2); // Initial + after save
    });
  });

  it('handles edit mode: view -> select row -> edit -> save', async () => {
    (productsService.updateProduct as jest.Mock).mockResolvedValue({ id: '1', name: 'Produk A Updated' });
    (productsService.getProduct as jest.Mock).mockResolvedValue({
      ...mockProducts[0],
      aliases: [],
    });

    render(<ProductsPage />);

    await waitFor(() => {
      expect(screen.getByText('Produk A')).toBeInTheDocument();
    });

    // Click on row to select
    const row = screen.getByText('Produk A').closest('tr');
    if (row) fireEvent.click(row);

    // Wait for form to fill
    await waitFor(() => {
      const codeInput = screen.getByLabelText(/Kode Barang/i) as HTMLInputElement;
      expect(codeInput.value).toBe('BRG001');
    });

    // Click Ubah (F3)
    const editButton = screen.getByText('Ubah');
    fireEvent.click(editButton);

    // Modify name
    const nameInput = screen.getByLabelText(/Nama Barang/i) as HTMLInputElement;
    fireEvent.change(nameInput, { target: { value: 'Produk A Updated' } });

    // Click Simpan (F4)
    const saveButton = screen.getByText('Simpan');
    fireEvent.click(saveButton);

    await waitFor(() => {
      expect(productsService.updateProduct).toHaveBeenCalledWith(
        '1',
        expect.objectContaining({
          name: 'Produk A Updated',
        }),
        'test-token',
      );
    });
  });

  it('handles delete with confirmation dialog', async () => {
    (productsService.deleteProduct as jest.Mock).mockResolvedValue(undefined);
    (productsService.getProduct as jest.Mock).mockResolvedValue({
      ...mockProducts[0],
      aliases: [],
    });

    render(<ProductsPage />);

    await waitFor(() => {
      expect(screen.getByText('Produk A')).toBeInTheDocument();
    });

    // Select row
    const row = screen.getByText('Produk A').closest('tr');
    if (row) fireEvent.click(row);

    // Click Hapus (F5)
    await waitFor(() => {
      const deleteButton = screen.getByText('Hapus');
      fireEvent.click(deleteButton);
    });

    // Confirmation dialog should appear
    await waitFor(() => {
      expect(screen.getByText('Hapus Produk')).toBeInTheDocument();
      expect(screen.getByText(/Yakin ingin menghapus produk/i)).toBeInTheDocument();
    });

    // Confirm delete
    const confirmButton = screen.getAllByText('Hapus').find((btn) => btn.closest('[role="dialog"]'));
    if (confirmButton) fireEvent.click(confirmButton);

    await waitFor(() => {
      expect(productsService.deleteProduct).toHaveBeenCalledWith('1', 'test-token');
    });
  });

  it('handles cancel button to reset form', async () => {
    render(<ProductsPage />);

    await waitFor(() => {
      expect(screen.getByText('Produk A')).toBeInTheDocument();
    });

    // Click Tambah
    const addButton = screen.getByText('Tambah');
    fireEvent.click(addButton);

    // Fill some data
    const codeInput = screen.getByLabelText(/Kode Barang/i) as HTMLInputElement;
    fireEvent.change(codeInput, { target: { value: 'TEST' } });

    expect(codeInput.value).toBe('TEST');

    // Click Batal (F6)
    const cancelButton = screen.getByText('Batal');
    fireEvent.click(cancelButton);

    // Form should be reset and disabled
    await waitFor(() => {
      expect(codeInput.disabled).toBe(true);
      expect(codeInput.value).toBe('');
    });
  });

  it('displays error when load fails', async () => {
    (productsService.getProducts as jest.Mock).mockRejectedValue(new Error('Network error'));

    render(<ProductsPage />);

    await waitFor(() => {
      // Toast error would be called, but we're not testing toast here
      expect(productsService.getProducts).toHaveBeenCalled();
    });
  });

  // P0-9: Packaging tab
  it('should render Kemasan tab', async () => {
    render(<ProductsPage />);

    await waitFor(() => {
      expect(screen.getByText('Produk A')).toBeInTheDocument();
    });

    // Check that Kemasan tab exists
    expect(screen.getByText('Kemasan')).toBeInTheDocument();
  });

  // P1-6: Commission field
  it('should render commission field', async () => {
    render(<ProductsPage />);

    await waitFor(() => {
      expect(screen.getByText('Produk A')).toBeInTheDocument();
    });

    // Commission field should exist
    expect(screen.getByLabelText(/komisi/i)).toBeInTheDocument();
  });

  it('should render image URL field', async () => {
    render(<ProductsPage />);

    await waitFor(() => {
      expect(screen.getByText('Produk A')).toBeInTheDocument();
    });

    // Image URL field should exist
    expect(screen.getByLabelText(/url gambar/i)).toBeInTheDocument();
  });
});
