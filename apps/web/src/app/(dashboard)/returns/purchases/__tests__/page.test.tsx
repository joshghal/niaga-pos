import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import PurchaseReturnsPage from '../page';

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

jest.mock('@/services/purchases.service', () => ({
  purchasesService: {
    getPurchase: jest.fn(),
  },
}));

jest.mock('@/services/returns.service', () => ({
  returnsService: {
    getPurchaseReturns: jest.fn().mockResolvedValue({ data: [], meta: { total: 0, page: 1, limit: 50, totalPages: 0 } }),
    createPurchaseReturn: jest.fn().mockResolvedValue([]),
  },
}));

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
  usePathname: () => '/returns/purchases',
}));

describe('PurchaseReturnsPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders the page with title', () => {
    render(<PurchaseReturnsPage />);
    expect(screen.getByText('Retur Pembelian')).toBeInTheDocument();
    expect(screen.getByText('Riwayat Retur')).toBeInTheDocument();
  });

  it('searches for purchase invoice and displays items', async () => {
    const { purchasesService } = require('@/services/purchases.service');
    const mockPurchase = {
      id: 'purchase-1',
      invoiceNumber: 'PO-001',
      purchaseDate: '2026-02-10',
      total: '200000',
      supplier: { code: 'S001', name: 'Supplier A' },
      details: [
        {
          productId: 'prod-1',
          quantity: 20,
          purchasePrice: '10000',
          product: { code: 'P001', name: 'Product A' },
        },
      ],
    };
    purchasesService.getPurchase.mockResolvedValue(mockPurchase);

    render(<PurchaseReturnsPage />);
    const searchInput = screen.getByPlaceholderText('Masukkan ID Faktur');
    const searchButton = screen.getByRole('button', { name: /cari/i });

    await userEvent.type(searchInput, 'purchase-1');
    await userEvent.click(searchButton);

    await waitFor(() => {
      expect(purchasesService.getPurchase).toHaveBeenCalledWith('purchase-1', 'test-token');
    });

    await waitFor(() => {
      expect(screen.getByText('PO-001')).toBeInTheDocument();
      expect(screen.getByText('Product A')).toBeInTheDocument();
    });
  });

  it('saves return with valid quantities', async () => {
    const { purchasesService } = require('@/services/purchases.service');
    const { returnsService } = require('@/services/returns.service');

    const mockPurchase = {
      id: 'purchase-1',
      invoiceNumber: 'PO-001',
      purchaseDate: '2026-02-10',
      total: '200000',
      supplier: { code: 'S001', name: 'Supplier A' },
      details: [
        {
          productId: 'prod-1',
          quantity: 20,
          purchasePrice: '10000',
          product: { code: 'P001', name: 'Product A' },
        },
      ],
    };
    purchasesService.getPurchase.mockResolvedValue(mockPurchase);

    render(<PurchaseReturnsPage />);

    // Search
    const searchInput = screen.getByPlaceholderText('Masukkan ID Faktur');
    await userEvent.type(searchInput, 'purchase-1');
    await userEvent.click(screen.getByRole('button', { name: /cari/i }));

    await waitFor(() => {
      expect(screen.getByText('Product A')).toBeInTheDocument();
    });

    // Enter return quantity
    const qtyInputs = screen.getAllByDisplayValue('0');
    await userEvent.clear(qtyInputs[0]);
    await userEvent.type(qtyInputs[0], '8');

    // Save
    const saveButton = screen.getByRole('button', { name: /simpan/i });
    await userEvent.click(saveButton);

    await waitFor(() => {
      expect(returnsService.createPurchaseReturn).toHaveBeenCalledWith(
        {
          purchaseHeaderId: 'purchase-1',
          items: [{ productId: 'prod-1', quantity: 8, reason: 'Retur Pembelian' }],
        },
        'test-token'
      );
    });

    expect(toast.success).toHaveBeenCalledWith('Retur berhasil disimpan');
  });
});
