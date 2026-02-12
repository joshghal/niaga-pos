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

jest.mock('@/services/products.service', () => ({
  productsService: {
    getProducts: jest.fn().mockResolvedValue({
      data: [{
        id: 'prod-1', code: 'BRG001', barcode: '1234567890', name: 'Test Product',
        unit: 'PCS', costPrice: '8000', sellPrice1: '10000', stockActual: 50,
        isActive: true, categoryId: 1, category: { id: 1, name: 'Makanan' },
      }],
      meta: { total: 1, page: 1, limit: 20, totalPages: 1 },
    }),
    getProduct: jest.fn().mockResolvedValue({
      id: 'prod-1', code: 'BRG001', barcode: '1234567890', name: 'Test Product',
      unit: 'PCS', costPrice: '8000', sellPrice1: '10000', stockActual: 50,
      isActive: true, categoryId: 1, category: { id: 1, name: 'Makanan' },
      aliases: [{ id: 'a1', alias: 'Test Alias', productId: 'prod-1' }],
      prices: [
        { priceType: 1, sellPrice: '10000', minQuantity: 1 },
        { priceType: 2, sellPrice: '9000', minQuantity: 10 },
      ],
    }),
    getFifoBatches: jest.fn().mockResolvedValue([
      { purchaseDate: '2026-01-10', invoice: 'PB-001', remaining: 30, costPrice: '8000' },
      { purchaseDate: '2026-01-15', invoice: 'PB-002', remaining: 20, costPrice: '8500' },
    ]),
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
      meta: { total: 1, page: 1, limit: 100, totalPages: 1 },
    }),
  },
}));

jest.mock('@/services/suppliers.service', () => ({
  suppliersService: {
    getSuppliers: jest.fn().mockResolvedValue({
      data: [],
      meta: { total: 0, page: 1, limit: 100, totalPages: 0 },
    }),
  },
}));

describe('ProductsPage', () => {
  beforeEach(() => jest.clearAllMocks());

  it('renders page title', async () => {
    render(<ProductsPage />);
    expect(screen.getByText('Data Barang')).toBeInTheDocument();
  });

  it('renders breakpoint and fifo tab triggers', async () => {
    render(<ProductsPage />);
    expect(screen.getByText('Harga Breakpoint')).toBeInTheDocument();
    expect(screen.getByText('Batch FIFO')).toBeInTheDocument();
  });

  it('loads product data from service', async () => {
    render(<ProductsPage />);
    await waitFor(() => {
      expect(screen.getByText('BRG001')).toBeInTheDocument();
      expect(screen.getByText('Test Product')).toBeInTheDocument();
    });
  });

  it('shows Margin column header', () => {
    render(<ProductsPage />);
    expect(screen.getByText('Margin')).toBeInTheDocument();
  });

  it('calculates and displays margin percentage', async () => {
    render(<ProductsPage />);
    // costPrice=8000, sellPrice1=10000 → margin = (10000-8000)/8000*100 = 25.0%
    await waitFor(() => {
      expect(screen.getByText('25.0%')).toBeInTheDocument();
    });
  });

  it('renders isPriceLocked checkbox', () => {
    render(<ProductsPage />);
    expect(screen.getByText('Kunci Harga')).toBeInTheDocument();
  });
});
