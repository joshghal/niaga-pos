import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import SaleReturnsPage from '../page';

jest.mock('sonner', () => ({
  toast: {
    success: jest.fn(),
    error: jest.fn(),
  },
}));

jest.mock('@/hooks/use-auth', () => ({
  useAuthStore: jest.fn((selector) =>
    selector({ accessToken: 'test-token', user: { role: 'admin' }, isAuthenticated: true })
  ),
}));

jest.mock('@/services/sales.service', () => ({
  salesService: {
    getSale: jest.fn(),
    listSales: jest.fn(),
  },
}));

jest.mock('@/services/returns.service', () => ({
  returnsService: {
    getSaleReturns: jest.fn().mockResolvedValue({ data: [], meta: { total: 0, page: 1, limit: 50, totalPages: 0 } }),
    createSaleReturn: jest.fn().mockResolvedValue([]),
  },
}));

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
  usePathname: () => '/returns/sales',
}));

describe('SaleReturnsPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders the page with title', () => {
    render(<SaleReturnsPage />);
    expect(screen.getByText('Retur Penjualan')).toBeInTheDocument();
    expect(screen.getByText('Riwayat Retur')).toBeInTheDocument();
  });

  it('searches for invoice by number and displays items', async () => {
    const { salesService } = require('@/services/sales.service');
    const mockSale = {
      id: 'sale-1',
      invoiceNumber: 'INV-001',
      saleDate: '2026-02-10',
      total: '100000',
      customer: { code: 'C001', name: 'Customer A' },
      items: [
        {
          productId: 'prod-1',
          quantity: 10,
          sellPrice: '10000',
          product: { code: 'P001', name: 'Product A' },
        },
      ],
    };
    salesService.listSales.mockResolvedValue({ data: [{ id: 'sale-1' }], meta: {} });
    salesService.getSale.mockResolvedValue(mockSale);

    render(<SaleReturnsPage />);
    const searchInput = screen.getByPlaceholderText('Masukkan No Faktur');
    const searchButton = screen.getByRole('button', { name: /cari/i });

    await userEvent.type(searchInput, 'INV-001');
    await userEvent.click(searchButton);

    await waitFor(() => {
      expect(salesService.listSales).toHaveBeenCalledWith({ search: 'INV-001' }, 'test-token');
    });

    await waitFor(() => {
      expect(screen.getByText('INV-001')).toBeInTheDocument();
      expect(screen.getByText('Product A')).toBeInTheDocument();
    });
  });

  it('saves return with valid quantities', async () => {
    const { salesService } = require('@/services/sales.service');
    const { returnsService } = require('@/services/returns.service');

    const mockSale = {
      id: 'sale-1',
      invoiceNumber: 'INV-001',
      saleDate: '2026-02-10',
      total: '100000',
      customer: { code: 'C001', name: 'Customer A' },
      items: [
        {
          productId: 'prod-1',
          quantity: 10,
          sellPrice: '10000',
          product: { code: 'P001', name: 'Product A' },
        },
      ],
    };
    salesService.listSales.mockResolvedValue({ data: [{ id: 'sale-1' }], meta: {} });
    salesService.getSale.mockResolvedValue(mockSale);

    render(<SaleReturnsPage />);

    // Search
    const searchInput = screen.getByPlaceholderText('Masukkan No Faktur');
    await userEvent.type(searchInput, 'INV-001');
    await userEvent.click(screen.getByRole('button', { name: /cari/i }));

    await waitFor(() => {
      expect(screen.getByText('Product A')).toBeInTheDocument();
    });

    // Enter return quantity
    const qtyInputs = screen.getAllByDisplayValue('0');
    await userEvent.clear(qtyInputs[0]);
    await userEvent.type(qtyInputs[0], '5');

    // Save
    const saveButton = screen.getByRole('button', { name: /simpan/i });
    await userEvent.click(saveButton);

    await waitFor(() => {
      expect(returnsService.createSaleReturn).toHaveBeenCalledWith(
        expect.objectContaining({
          saleHeaderId: 'sale-1',
          items: [{ productId: 'prod-1', quantity: 5, reason: 'Retur Penjualan' }],
        }),
        'test-token'
      );
    });

    expect(toast.success).toHaveBeenCalledWith('Retur berhasil disimpan');
  });

  it('F6 clears selection and search', async () => {
    const { salesService } = require('@/services/sales.service');
    const mockSale = {
      id: 'sale-1',
      invoiceNumber: 'INV-001',
      saleDate: '2026-02-10',
      total: '100000',
      customer: { code: 'C001', name: 'Customer A' },
      items: [{ productId: 'prod-1', quantity: 10, sellPrice: '10000', product: { code: 'P001', name: 'Product A' } }],
    };
    salesService.listSales.mockResolvedValue({ data: [{ id: 'sale-1' }], meta: {} });
    salesService.getSale.mockResolvedValue(mockSale);

    render(<SaleReturnsPage />);

    // Search and select
    const searchInput = screen.getByPlaceholderText('Masukkan No Faktur');
    await userEvent.type(searchInput, 'INV-001');
    await userEvent.click(screen.getByRole('button', { name: /cari/i }));

    await waitFor(() => {
      expect(screen.getByText('INV-001')).toBeInTheDocument();
    });

    // Press F6 to clear
    fireEvent.keyDown(document, { key: 'F6' });

    await waitFor(() => {
      expect(screen.queryByText('INV-001')).not.toBeInTheDocument();
    });
  });

  it('renders non-invoice toggle', () => {
    render(<SaleReturnsPage />);
    expect(screen.getByText('Retur Non-Faktur')).toBeInTheDocument();
  });

  it('renders deduct points checkbox when invoice selected', async () => {
    const { salesService } = require('@/services/sales.service');
    const mockSale = {
      id: 'sale-1',
      invoiceNumber: 'INV-001',
      saleDate: '2026-02-10',
      total: '100000',
      customer: { code: 'C001', name: 'Customer A' },
      items: [{ productId: 'prod-1', quantity: 10, sellPrice: '10000', product: { code: 'P001', name: 'Product A' } }],
    };
    salesService.listSales.mockResolvedValue({ data: [{ id: 'sale-1' }], meta: {} });
    salesService.getSale.mockResolvedValue(mockSale);

    render(<SaleReturnsPage />);

    const searchInput = screen.getByPlaceholderText('Masukkan No Faktur');
    await userEvent.type(searchInput, 'INV-001');
    await userEvent.click(screen.getByRole('button', { name: /cari/i }));

    await waitFor(() => {
      expect(screen.getByText('Potong Poin')).toBeInTheDocument();
      expect(screen.getByText('Mode Retur:')).toBeInTheDocument();
    });
  });

  it('renders return mode selector with correct options', async () => {
    const { salesService } = require('@/services/sales.service');
    const mockSale = {
      id: 'sale-1',
      invoiceNumber: 'INV-001',
      saleDate: '2026-02-10',
      total: '100000',
      customer: { code: 'C001', name: 'Customer A' },
      items: [{ productId: 'prod-1', quantity: 10, sellPrice: '10000', product: { code: 'P001', name: 'Product A' } }],
    };
    salesService.listSales.mockResolvedValue({ data: [{ id: 'sale-1' }], meta: {} });
    salesService.getSale.mockResolvedValue(mockSale);

    render(<SaleReturnsPage />);

    const searchInput = screen.getByPlaceholderText('Masukkan No Faktur');
    await userEvent.type(searchInput, 'INV-001');
    await userEvent.click(screen.getByRole('button', { name: /cari/i }));

    await waitFor(() => {
      expect(screen.getByText('Tunai')).toBeInTheDocument();
      expect(screen.getByText('Deposit')).toBeInTheDocument();
      expect(screen.getByText('Poin')).toBeInTheDocument();
    });
  });

  it('sends deductPoints=false when checkbox unchecked', async () => {
    const { salesService } = require('@/services/sales.service');
    const { returnsService } = require('@/services/returns.service');

    const mockSale = {
      id: 'sale-1',
      invoiceNumber: 'INV-001',
      saleDate: '2026-02-10',
      total: '100000',
      customer: { code: 'C001', name: 'Customer A' },
      items: [{ productId: 'prod-1', quantity: 10, sellPrice: '10000', product: { code: 'P001', name: 'Product A' } }],
    };
    salesService.listSales.mockResolvedValue({ data: [{ id: 'sale-1' }], meta: {} });
    salesService.getSale.mockResolvedValue(mockSale);

    render(<SaleReturnsPage />);

    // Search
    const searchInput = screen.getByPlaceholderText('Masukkan No Faktur');
    await userEvent.type(searchInput, 'INV-001');
    await userEvent.click(screen.getByRole('button', { name: /cari/i }));

    await waitFor(() => {
      expect(screen.getByText('Potong Poin')).toBeInTheDocument();
    });

    // Uncheck deduct points
    const deductPointsCheckbox = screen.getByLabelText('Potong Poin');
    await userEvent.click(deductPointsCheckbox);

    // Enter return quantity
    const qtyInputs = screen.getAllByDisplayValue('0');
    await userEvent.clear(qtyInputs[0]);
    await userEvent.type(qtyInputs[0], '5');

    // Save
    const saveButton = screen.getByRole('button', { name: /simpan/i });
    await userEvent.click(saveButton);

    await waitFor(() => {
      expect(returnsService.createSaleReturn).toHaveBeenCalledWith(
        expect.objectContaining({
          saleHeaderId: 'sale-1',
          deductPoints: false,
          returnMode: 'cash',
        }),
        'test-token'
      );
    });
  });
});
