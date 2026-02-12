import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import PurchaseListPage from '../page';

jest.mock('sonner', () => ({
  toast: {
    success: jest.fn(),
    error: jest.fn(),
    info: jest.fn(),
  },
}));

const mockPush = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush, replace: jest.fn() }),
  usePathname: () => '/purchases',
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

jest.mock('@/hooks/use-hotkeys', () => ({
  useHotkeys: jest.fn(),
}));

jest.mock('@/services/purchases.service', () => ({
  purchasesService: {
    listPurchases: jest.fn().mockResolvedValue({
      data: [
        {
          id: 'purch-1',
          invoiceNumber: 'PB-001',
          purchaseDate: '2026-01-15',
          supplierId: 'sup-1',
          purchaseType: 'tunai',
          total: '1000000',
          downPayment: '0',
          settlement: 'lunas',
          isCancelled: false,
          supplier: { code: 'S001', name: 'Supplier Alpha' },
        },
        {
          id: 'purch-2',
          invoiceNumber: 'PB-002',
          purchaseDate: '2026-01-16',
          supplierId: 'sup-2',
          purchaseType: 'kredit',
          total: '2000000',
          downPayment: '500000',
          settlement: 'belum_lunas',
          isCancelled: false,
          supplier: { code: 'S002', name: 'Supplier Beta' },
        },
      ],
      meta: { total: 2 },
    }),
    getPurchase: jest.fn(),
  },
}));

jest.mock('@/services/suppliers.service', () => ({
  suppliersService: {
    getSuppliers: jest.fn().mockResolvedValue({
      data: [{ id: 'sup-1', code: 'S001', name: 'Supplier Alpha' }],
      meta: { total: 1 },
    }),
  },
}));

jest.mock('@/components/shared/combobox-search', () => ({
  ComboboxSearch: (props: any) => <input data-testid="combobox-supplier" onChange={() => props.onChange?.('')} />,
}));

describe('PurchaseListPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPush.mockClear();
  });

  it('renders page title', async () => {
    render(<PurchaseListPage />);
    expect(screen.getByText('Daftar Pembelian')).toBeInTheDocument();
  });

  it('renders table headers', async () => {
    render(<PurchaseListPage />);
    expect(screen.getByText('No Faktur')).toBeInTheDocument();
    expect(screen.getByText('Tanggal')).toBeInTheDocument();
    expect(screen.getByText('Aksi')).toBeInTheDocument();
    // "Supplier" appears in both filter label and table header
    expect(screen.getAllByText('Supplier').length).toBeGreaterThanOrEqual(1);
  });

  it('renders filter controls', async () => {
    render(<PurchaseListPage />);
    expect(screen.getByPlaceholderText('Cari faktur / supplier...')).toBeInTheDocument();
    expect(screen.getByTestId('combobox-supplier')).toBeInTheDocument();
  });

  it('renders Pembelian Baru button', async () => {
    render(<PurchaseListPage />);
    expect(screen.getByRole('button', { name: /pembelian baru/i })).toBeInTheDocument();
  });

  it('loads and displays purchase data', async () => {
    render(<PurchaseListPage />);
    await waitFor(() => {
      expect(screen.getByText('PB-001')).toBeInTheDocument();
      expect(screen.getByText('Supplier Alpha')).toBeInTheDocument();
      expect(screen.getByText('PB-002')).toBeInTheDocument();
      expect(screen.getByText('Supplier Beta')).toBeInTheDocument();
    });
  });

  it('displays settlement badges correctly', async () => {
    render(<PurchaseListPage />);
    await waitFor(() => {
      expect(screen.getByText('Lunas')).toBeInTheDocument();
      expect(screen.getByText('Belum Lunas')).toBeInTheDocument();
    });
  });

  it('opens detail dialog when Lihat is clicked', async () => {
    render(<PurchaseListPage />);
    await waitFor(() => {
      expect(screen.getByText('PB-001')).toBeInTheDocument();
    });

    const viewButtons = screen.getAllByRole('button', { name: /lihat/i });
    fireEvent.click(viewButtons[0]);

    await waitFor(() => {
      expect(screen.getByText('Detail Pembelian')).toBeInTheDocument();
    });
  });

  it('navigates to edit for koreksi', async () => {
    render(<PurchaseListPage />);
    await waitFor(() => {
      expect(screen.getByText('PB-001')).toBeInTheDocument();
    });

    const koreksiButtons = screen.getAllByRole('button', { name: /koreksi/i });
    fireEvent.click(koreksiButtons[0]);

    expect(mockPush).toHaveBeenCalledWith('/purchases/new?edit=purch-1');
  });

  it('navigates to new purchase page', async () => {
    render(<PurchaseListPage />);

    const newButton = screen.getByRole('button', { name: /pembelian baru/i });
    fireEvent.click(newButton);

    expect(mockPush).toHaveBeenCalledWith('/purchases/new');
  });
});
