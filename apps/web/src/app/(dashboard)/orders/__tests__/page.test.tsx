import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import OrdersPage from '../page';

jest.mock('@/services/reorder.service', () => ({
  reorderService: {
    getSuggestions: jest.fn().mockResolvedValue({
      data: [
        {
          id: 'p1',
          productCode: 'BRG001',
          productName: 'Barang A',
          currentStock: 5,
          minQuantity: 10,
          maxQuantity: 100,
          unit: 'Pcs',
          purchasePrice: 10000,
          orderQuantity: 0,
        },
      ],
    }),
    calculate: jest.fn().mockResolvedValue({
      data: [
        {
          id: 'p1',
          productCode: 'BRG001',
          productName: 'Barang A',
          currentStock: 5,
          minQuantity: 10,
          maxQuantity: 100,
          unit: 'Pcs',
          purchasePrice: 10000,
          orderQuantity: 95,
        },
      ],
    }),
    saveReorder: jest.fn().mockResolvedValue({ orderId: 'ord1' }),
    getHistory: jest.fn().mockResolvedValue({
      data: [
        {
          id: 'ord1',
          orderDate: '2026-02-10',
          supplierName: 'Supplier A',
          totalItems: 3,
          totalAmount: 1000000,
          status: 'pending',
        },
      ],
    }),
  },
}));

jest.mock('@/services/suppliers.service', () => ({
  suppliersService: {
    getSuppliers: jest.fn().mockResolvedValue({
      data: [
        { id: 's1', code: 'SUP001', name: 'Supplier A' },
      ],
    }),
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
  usePathname: () => '/orders',
}));

describe('OrdersPage', () => {
  it('renders orders page with tabs', async () => {
    render(<OrdersPage />);

    await waitFor(() => {
      expect(screen.getByText('Pemesanan / Purchase Orders')).toBeInTheDocument();
      expect(screen.getByText('Saran Pemesanan')).toBeInTheDocument();
      expect(screen.getByText('Riwayat')).toBeInTheDocument();
    });
  });

  it('shows calculation method selector', async () => {
    render(<OrdersPage />);

    await waitFor(() => {
      expect(screen.getByText('Metode Kalkulasi')).toBeInTheDocument();
    });
  });

  it('shows history tab trigger', async () => {
    render(<OrdersPage />);

    await waitFor(() => {
      expect(screen.getByText('Riwayat')).toBeInTheDocument();
    });
  });
});
