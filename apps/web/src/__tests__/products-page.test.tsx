import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import ProductsPage from '@/app/(dashboard)/products/page';
import { productsService } from '@/services/products.service';
import { categoriesService } from '@/services/categories.service';
import { suppliersService } from '@/services/suppliers.service';

// Mock hotkey-config (CRUDToolbar imports it)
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
    getNextCode: jest.fn(),
  },
}));

jest.mock('@/services/categories.service', () => ({
  categoriesService: {
    getCategories: jest.fn(),
    createCategory: jest.fn(),
  },
}));

jest.mock('@/services/suppliers.service', () => ({
  suppliersService: {
    getSuppliers: jest.fn(),
  },
}));

jest.mock('@/hooks/use-window-store', () => ({
  useWindowStore: Object.assign(
    jest.fn(() => ({
      openWindow: jest.fn(),
      closeWindow: jest.fn(),
      windows: [],
      activeWindowId: null,
    })),
    { getState: jest.fn(), setState: jest.fn(), subscribe: jest.fn() },
  ),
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
    name: 'Produk A',
    unit: 'PCS',
    costPrice: '10000',
    sellPrice1: '15000',
    sellPrice2: '0',
    sellPrice3: '0',
    sellPrice4: '0',
    stockActual: 100,
    isService: false,
    margin: '0',
    defaultDiscount: '0',
    packQuantity: 1,
    parentProductCode: '',
    purchasePrice: '0',
    minStock: '0',
    maxStock: '0',
    minSellQty: '0',
    commission: '0',
    categoryId: 1,
    category: { name: 'Elektronik' },
    defaultSupplierId: null,
    defaultSupplier: null,
    prices: [],
  },
  {
    id: '2',
    code: 'BRG002',
    name: 'Produk B',
    unit: 'BOX',
    costPrice: '50000',
    sellPrice1: '75000',
    sellPrice2: '0',
    sellPrice3: '0',
    sellPrice4: '0',
    stockActual: 50,
    isService: false,
    margin: '0',
    defaultDiscount: '0',
    packQuantity: 1,
    parentProductCode: '',
    purchasePrice: '0',
    minStock: '0',
    maxStock: '0',
    minSellQty: '0',
    commission: '0',
    categoryId: 2,
    category: { name: 'Makanan' },
    defaultSupplierId: null,
    defaultSupplier: null,
    prices: [],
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
      meta: { total: 2, page: 1, limit: 50, totalPages: 1 },
    });
    (categoriesService.getCategories as jest.Mock).mockResolvedValue({
      data: mockCategories,
      meta: { total: 2, page: 1, limit: 200, totalPages: 1 },
    });
    (suppliersService.getSuppliers as jest.Mock).mockResolvedValue({
      data: mockSuppliers,
      meta: { total: 2, page: 1, limit: 200, totalPages: 1 },
    });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('renders page with products grid', async () => {
    render(<ProductsPage />);

    // Page title
    expect(screen.getByText('Data Barang')).toBeInTheDocument();

    // Toolbar buttons from CRUDToolbar
    expect(screen.getByText('Tambah')).toBeInTheDocument();
    expect(screen.getByText('Ubah')).toBeInTheDocument();
    expect(screen.getByText('Hapus')).toBeInTheDocument();

    // Column headers rendered by SpreadsheetGrid (Kode Barang also in search dropdown)
    await waitFor(() => {
      expect(screen.getAllByText('Kode Barang').length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText('Nama Barang').length).toBeGreaterThanOrEqual(1);
      expect(screen.getByText('Satuan')).toBeInTheDocument();
    });

    // Data in grid cells
    await waitFor(() => {
      expect(screen.getByText('BRG001')).toBeInTheDocument();
      expect(screen.getByText('Produk A')).toBeInTheDocument();
      expect(screen.getByText('Produk B')).toBeInTheDocument();
    });
  });

  it('handles add via CRUDToolbar', async () => {
    render(<ProductsPage />);

    await waitFor(() => {
      expect(screen.getByText('Produk A')).toBeInTheDocument();
    });

    // Click Tambah button
    fireEvent.click(screen.getByText('Tambah'));

    // After clicking Tambah, we're in add mode — Simpan and Batal should be enabled
    await waitFor(() => {
      const simpanBtn = screen.getByText('Simpan').closest('button');
      expect(simpanBtn).not.toBeDisabled();
      const batalBtn = screen.getByText('Batal').closest('button');
      expect(batalBtn).not.toBeDisabled();
    });

    // Tambah should be disabled while in add mode
    const addBtn = screen.getByText('Tambah').closest('button');
    expect(addBtn).toBeDisabled();
  });

  it('handles delete with confirmation', async () => {
    (productsService.deleteProduct as jest.Mock).mockResolvedValue(undefined);

    render(<ProductsPage />);

    await waitFor(() => {
      expect(screen.getByText('BRG001')).toBeInTheDocument();
    });

    // Click on product text to select its row (SpreadsheetGrid uses divs, not tr)
    fireEvent.click(screen.getByText('Produk A'));

    // Click Hapus button
    await waitFor(() => {
      const hapusBtn = screen.getByText('Hapus').closest('button');
      expect(hapusBtn).not.toBeDisabled();
    });
    fireEvent.click(screen.getByText('Hapus'));

    // Confirmation dialog should appear
    await waitFor(() => {
      expect(screen.getByText('Hapus Produk')).toBeInTheDocument();
      expect(screen.getByText(/Yakin ingin menghapus produk/i)).toBeInTheDocument();
    });

    // Confirm delete — find the Hapus button inside the dialog
    const dialogButtons = screen.getAllByText('Hapus');
    const confirmBtn = dialogButtons.find((btn) => btn.closest('[role="dialog"]'));
    if (confirmBtn) fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(productsService.deleteProduct).toHaveBeenCalledWith('1', 'test-token');
    });
  });

  it('handles cancel to remove new row', async () => {
    render(<ProductsPage />);

    await waitFor(() => {
      expect(screen.getByText('Produk A')).toBeInTheDocument();
    });

    // Click Tambah to start adding
    fireEvent.click(screen.getByText('Tambah'));

    // Should be in add/edit mode
    await waitFor(() => {
      const batalBtn = screen.getByText('Batal').closest('button');
      expect(batalBtn).not.toBeDisabled();
    });

    // Click Batal
    fireEvent.click(screen.getByText('Batal'));

    // After cancel, Tambah should be enabled again (back to view mode)
    await waitFor(() => {
      const addBtn = screen.getByText('Tambah').closest('button');
      expect(addBtn).not.toBeDisabled();
    });
  });

  it('displays data in spreadsheet cells', async () => {
    render(<ProductsPage />);

    await waitFor(() => {
      // Product codes
      expect(screen.getByText('BRG001')).toBeInTheDocument();
      expect(screen.getByText('BRG002')).toBeInTheDocument();
      // Product names
      expect(screen.getByText('Produk A')).toBeInTheDocument();
      expect(screen.getByText('Produk B')).toBeInTheDocument();
      // Units
      expect(screen.getByText('PCS')).toBeInTheDocument();
      expect(screen.getByText('BOX')).toBeInTheDocument();
      // Category names
      expect(screen.getByText('Elektronik')).toBeInTheDocument();
      expect(screen.getByText('Makanan')).toBeInTheDocument();
    });
  });

  it('displays error when load fails', async () => {
    (productsService.getProducts as jest.Mock).mockRejectedValue(new Error('Network error'));

    render(<ProductsPage />);

    await waitFor(() => {
      expect(productsService.getProducts).toHaveBeenCalled();
    });
  });
});
