import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import TransfersPage from '../page';

jest.mock('@/services/inventory.service', () => ({
  inventoryService: {
    getTransfers: jest.fn().mockResolvedValue({
      data: [
        {
          id: '1',
          transferDate: '2026-02-10',
          transferType: 'Konsinyasi',
          product: { name: 'Barang A' },
          quantity: 10,
          sellPrice: '50000',
          customer: { name: 'Cabang Jakarta' },
        },
      ],
    }),
    getTransferTypes: jest.fn().mockResolvedValue([
      { id: 't1', name: 'Konsinyasi' },
      { id: 't2', name: 'Pinjaman' },
    ]),
    createTransfer: jest.fn().mockResolvedValue({ id: '2' }),
  },
}));

jest.mock('@/services/products.service', () => ({
  productsService: {
    getProducts: jest.fn().mockResolvedValue({
      data: [{ id: 'p1', code: 'BRG001', name: 'Barang A' }],
    }),
    lookupProduct: jest.fn().mockResolvedValue({ id: 'p1', name: 'Barang A' }),
  },
}));

jest.mock('@/services/customers.service', () => ({
  customersService: {
    getCustomers: jest.fn().mockResolvedValue({
      data: [{ id: 'c1', code: 'CAB001', name: 'Cabang Jakarta' }],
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
  usePathname: () => '/inventory/transfers',
}));

describe('TransfersPage', () => {
  it('renders transfers list with transfer types', async () => {
    render(<TransfersPage />);

    await waitFor(() => {
      expect(screen.getByText('Transfer Stok / Stock Transfers')).toBeInTheDocument();
      expect(screen.getByText('Konsinyasi')).toBeInTheDocument();
      expect(screen.getByText('Barang A')).toBeInTheDocument();
      expect(screen.getByText('Cabang Jakarta')).toBeInTheDocument();
    });
  });

  it('F2 opens add dialog', async () => {
    render(<TransfersPage />);

    await waitFor(() => {
      expect(screen.getByText('Transfer Stok / Stock Transfers')).toBeInTheDocument();
    });

    fireEvent.keyDown(document, { key: 'F2' });

    await waitFor(() => {
      expect(screen.getByText('Tambah Transfer Stok')).toBeInTheDocument();
    });
  });
});
