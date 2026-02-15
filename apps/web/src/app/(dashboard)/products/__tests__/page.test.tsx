import { render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import ProductsPage from '../page';

jest.mock('sonner', () => ({
  toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() },
}));

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
  usePathname: () => '/products',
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

jest.mock('@/services/products.service', () => ({
  productsService: {
    getProducts: jest.fn().mockResolvedValue({
      data: [{
        id: 'prod-1', code: 'BRG001', name: 'Test Product',
        unit: 'PCS', costPrice: '8000', sellPrice1: '10000', stockActual: 50,
        isActive: true, categoryId: 1, category: { id: 1, name: 'Makanan' },
        prices: [],
      }],
      meta: { total: 1, page: 1, limit: 50, totalPages: 1 },
    }),
    getProduct: jest.fn().mockResolvedValue({
      id: 'prod-1', code: 'BRG001', name: 'Test Product',
      unit: 'PCS', costPrice: '8000', sellPrice1: '10000', stockActual: 50,
      aliases: [],
    }),
    getNextCode: jest.fn().mockResolvedValue('BRG002'),
    createProduct: jest.fn(),
    updateProduct: jest.fn(),
    deleteProduct: jest.fn(),
    addAlias: jest.fn(),
    deleteAlias: jest.fn(),
  },
}));

jest.mock('@/services/categories.service', () => ({
  categoriesService: {
    getCategories: jest.fn().mockResolvedValue({
      data: [{ id: 1, name: 'Makanan' }],
      meta: { total: 1, page: 1, limit: 200, totalPages: 1 },
    }),
    createCategory: jest.fn(),
  },
}));

jest.mock('@/services/suppliers.service', () => ({
  suppliersService: {
    getSuppliers: jest.fn().mockResolvedValue({
      data: [],
      meta: { total: 0, page: 1, limit: 200, totalPages: 0 },
    }),
  },
}));

describe('ProductsPage', () => {
  beforeEach(() => jest.clearAllMocks());

  it('renders page title', async () => {
    render(<ProductsPage />);
    expect(screen.getByText('Data Barang')).toBeInTheDocument();
  });

  it('loads product data from service', async () => {
    render(<ProductsPage />);
    await waitFor(() => {
      expect(screen.getByText('BRG001')).toBeInTheDocument();
      expect(screen.getByText('Test Product')).toBeInTheDocument();
    });
  });

  it('shows column headers', () => {
    render(<ProductsPage />);
    expect(screen.getAllByText('Kode Barang').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Nama Barang').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Harga Jual Umum')).toBeInTheDocument();
  });

  it('shows Tambah button in toolbar', () => {
    render(<ProductsPage />);
    expect(screen.getByText('Tambah')).toBeInTheDocument();
  });
});
