import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import AdjustmentsPage from '../page';

jest.mock('@/services/inventory.service', () => ({
  inventoryService: {
    getAdjustments: jest.fn().mockResolvedValue({
      data: [
        {
          id: '1',
          adjustmentDate: '2026-02-10',
          product: { code: 'BRG001', name: 'Barang A' },
          quantity: 10,
          reason: 'Stok opname',
          operator: { fullName: 'Admin' },
        },
      ],
    }),
    createAdjustment: jest.fn().mockResolvedValue({ id: '2' }),
  },
}));

jest.mock('@/services/products.service', () => ({
  productsService: {
    getProducts: jest.fn().mockResolvedValue({
      data: [
        { id: 'p1', code: 'BRG001', name: 'Barang A' },
      ],
    }),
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
  usePathname: () => '/inventory/adjustments',
}));

describe('AdjustmentsPage', () => {
  it('renders adjustments list', async () => {
    render(<AdjustmentsPage />);

    await waitFor(() => {
      expect(screen.getByText('Penyesuaian Stok / Stock Adjustments')).toBeInTheDocument();
      expect(screen.getByText('BRG001')).toBeInTheDocument();
      expect(screen.getByText('Barang A')).toBeInTheDocument();
      expect(screen.getByText('+10')).toBeInTheDocument();
    });
  });

  it('opens add dialog with product selector', async () => {
    render(<AdjustmentsPage />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /tambah/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /tambah/i }));

    await waitFor(() => {
      expect(screen.getByText('Tambah Penyesuaian Stok')).toBeInTheDocument();
      expect(screen.getByLabelText(/Quantity/)).toBeInTheDocument();
    });
  });

  it('F2 opens add dialog', async () => {
    render(<AdjustmentsPage />);

    await waitFor(() => {
      expect(screen.getByText('Penyesuaian Stok / Stock Adjustments')).toBeInTheDocument();
    });

    fireEvent.keyDown(document, { key: 'F2' });

    await waitFor(() => {
      expect(screen.getByText('Tambah Penyesuaian Stok')).toBeInTheDocument();
    });
  });
});
