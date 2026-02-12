import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import PriceCheckPage from '../page';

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

jest.mock('@/services/products.service', () => ({
  productsService: {
    getProducts: jest.fn().mockResolvedValue({
      data: [{
        id: 'prod-1',
        code: 'BRG001',
        name: 'Test Product',
        unit: 'PCS',
        stockActual: 100,
        prices: [
          { priceLevel: 1, sellPrice: 10000, minQuantity: 1 },
          { priceLevel: 2, sellPrice: 9500, minQuantity: 10 },
        ],
      }],
      meta: { total: 1, page: 1, limit: 1, totalPages: 1 },
    }),
  },
}));

describe('PriceCheckPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders page with input field', () => {
    render(<PriceCheckPage />);
    expect(screen.getByText('Cek Harga')).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/scan barcode/i)).toBeInTheDocument();
  });

  it('searches and displays product info on Enter key', async () => {
    const { productsService } = require('@/services/products.service');
    render(<PriceCheckPage />);

    const input = screen.getByPlaceholderText(/scan barcode/i);
    await userEvent.type(input, 'BRG001{Enter}');

    await waitFor(() => {
      expect(productsService.getProducts).toHaveBeenCalledWith(
        { search: 'BRG001', limit: 1 },
        'test-token'
      );
    });

    await waitFor(() => {
      expect(screen.getByText('Test Product')).toBeInTheDocument();
      expect(screen.getByText('BRG001')).toBeInTheDocument();
      expect(screen.getByText(/Stok:/)).toBeInTheDocument();
    });
  });

  it('shows not found message when product not exists', async () => {
    const { productsService } = require('@/services/products.service');
    productsService.getProducts.mockResolvedValueOnce({
      data: [],
      meta: { total: 0, page: 1, limit: 1, totalPages: 0 },
    });

    render(<PriceCheckPage />);

    const input = screen.getByPlaceholderText(/scan barcode/i);
    await userEvent.type(input, 'NOTFOUND{Enter}');

    await waitFor(() => {
      expect(screen.getByText('Barang tidak ditemukan')).toBeInTheDocument();
    });
  });
});
