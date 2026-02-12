import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import StockOpnamePage from '../page';

const mockSubmitStockOpname = jest.fn().mockResolvedValue({ message: 'ok' });
const mockGetProduct = jest.fn().mockResolvedValue({
  id: 'p1',
  code: 'BRG001',
  name: 'Barang A',
  unit: 'PCS',
  stockActual: 50,
});

jest.mock('@/services/inventory.service', () => ({
  inventoryService: {
    submitStockOpname: (...args: any[]) => mockSubmitStockOpname(...args),
  },
}));

jest.mock('@/services/products.service', () => ({
  productsService: {
    getProducts: jest.fn().mockResolvedValue({
      data: [{ id: 'p1', code: 'BRG001', name: 'Barang A' }],
    }),
    getProduct: (...args: any[]) => mockGetProduct(...args),
  },
}));

jest.mock('@/hooks/use-auth', () => {
  const state = { accessToken: 'test-token', user: { role: 'admin', username: 'admin' }, isAuthenticated: true };
  return {
    useAuthStore: Object.assign(
      jest.fn((selector?: any) => (selector ? selector(state) : state)),
      { getState: () => state, setState: jest.fn(), subscribe: jest.fn() },
    ),
  };
});

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
  usePathname: () => '/inventory/stock-opname',
}));

describe('StockOpnamePage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders page title "Stock Opname"', () => {
    render(<StockOpnamePage />);
    expect(screen.getByText('Stock Opname')).toBeInTheDocument();
  });

  it('renders submit button disabled when no items', () => {
    render(<StockOpnamePage />);
    const btn = screen.getByRole('button', { name: /proses opname/i });
    expect(btn).toBeDisabled();
  });

  it('renders product search combobox', () => {
    render(<StockOpnamePage />);
    expect(screen.getByRole('combobox')).toBeInTheDocument();
  });

  it('shows "Tidak ada data" when table is empty', () => {
    render(<StockOpnamePage />);
    expect(screen.getByText('Tidak ada data')).toBeInTheDocument();
  });

  it('displays column headers', () => {
    render(<StockOpnamePage />);
    expect(screen.getByText('Kode')).toBeInTheDocument();
    expect(screen.getByText('Nama Barang')).toBeInTheDocument();
    expect(screen.getByText('Satuan')).toBeInTheDocument();
    expect(screen.getByText('Stok Sistem')).toBeInTheDocument();
    expect(screen.getByText('Stok Fisik')).toBeInTheDocument();
    expect(screen.getByText('Selisih')).toBeInTheDocument();
  });
});
