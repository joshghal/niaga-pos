import { render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import DashboardPage from '../page';

jest.mock('sonner', () => ({
  toast: { success: jest.fn(), error: jest.fn() },
}));

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
  usePathname: () => '/',
}));

let mockUserRole = 'super_admin';

jest.mock('@/hooks/use-auth', () => ({
  useAuthStore: Object.assign(
    jest.fn((selector?: any) => {
      const state = {
        accessToken: 'test-token',
        user: { id: '1', uid: 'admin', fullName: 'Admin', role: mockUserRole },
        isAuthenticated: true,
      };
      return selector ? selector(state) : state;
    }),
    {
      getState: () => ({
        accessToken: 'test-token',
        user: { id: '1', uid: 'admin', fullName: 'Admin', role: mockUserRole },
      }),
      setState: jest.fn(),
      subscribe: jest.fn(),
    },
  ),
}));

const mockGetDashboardData = jest.fn();
jest.mock('@/services/dashboard.service', () => ({
  dashboardService: {
    getDashboardData: (...args: any[]) => mockGetDashboardData(...args),
  },
}));

const baseDashboardData = {
  salesToday: { count: 5, total: 500000, profit: 125000 },
  purchasesToday: { count: 3, total: 300000 },
  receivables: { totalOutstanding: 1000000, overdueCount: 2 },
  payables: { totalOutstanding: 750000, overdueCount: 1 },
  lowStockProducts: [
    { id: 'p1', code: 'BRG-001', name: 'Produk A', stockActual: 5, minStock: 20 },
  ],
  giroDueSoon: [
    { id: 'g1', giroNumber: 'GR-001', amount: 500000, dueDate: '2026-02-15', customerName: 'Toko ABC' },
  ],
  overdueGiros: [],
  recentSales: [
    { id: 's1', invoiceNumber: 'INV-001', date: '2026-02-10', total: 100000, customerName: 'Toko XYZ' },
  ],
};

describe('DashboardPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUserRole = 'super_admin';
    mockGetDashboardData.mockResolvedValue(baseDashboardData);
  });

  it('renders loading state initially', () => {
    render(<DashboardPage />);
    expect(screen.getByText('Dashboard')).toBeInTheDocument();
    expect(screen.getByText('Memuat data...')).toBeInTheDocument();
  });

  it('renders all 4 summary cards', async () => {
    render(<DashboardPage />);

    await waitFor(() => {
      expect(screen.getByText('Penjualan Hari Ini')).toBeInTheDocument();
      expect(screen.getByText('Pembelian Hari Ini')).toBeInTheDocument();
      expect(screen.getByText('Piutang')).toBeInTheDocument();
      expect(screen.getByText('Hutang')).toBeInTheDocument();
    });
  });

  it('shows transaction counts', async () => {
    render(<DashboardPage />);

    await waitFor(() => {
      expect(screen.getByText('5 transaksi')).toBeInTheDocument();
      expect(screen.getByText('3 transaksi')).toBeInTheDocument();
    });
  });

  it('shows profit for admin user', async () => {
    render(<DashboardPage />);

    await waitFor(() => {
      expect(screen.getByText(/Laba:/)).toBeInTheDocument();
    });
  });

  it('hides profit for non-admin user', async () => {
    mockUserRole = 'cashier';
    mockGetDashboardData.mockResolvedValue({
      ...baseDashboardData,
      salesToday: { count: 5, total: 500000 },
    });

    render(<DashboardPage />);

    await waitFor(() => {
      expect(screen.getByText('Penjualan Hari Ini')).toBeInTheDocument();
    });

    expect(screen.queryByText(/Laba:/)).not.toBeInTheDocument();
  });

  it('renders low stock products table', async () => {
    render(<DashboardPage />);

    await waitFor(() => {
      expect(screen.getByText('Stok Menipis')).toBeInTheDocument();
      expect(screen.getByText('BRG-001')).toBeInTheDocument();
      expect(screen.getByText('Produk A')).toBeInTheDocument();
    });
  });

  it('renders giro due soon table', async () => {
    render(<DashboardPage />);

    await waitFor(() => {
      expect(screen.getByText('Giro Jatuh Tempo (7 Hari)')).toBeInTheDocument();
      expect(screen.getByText('GR-001')).toBeInTheDocument();
      expect(screen.getByText('Toko ABC')).toBeInTheDocument();
    });
  });

  it('renders recent sales table', async () => {
    render(<DashboardPage />);

    await waitFor(() => {
      expect(screen.getByText('Transaksi Terakhir')).toBeInTheDocument();
      expect(screen.getByText('INV-001')).toBeInTheDocument();
      expect(screen.getByText('Toko XYZ')).toBeInTheDocument();
    });
  });

  it('shows overdue counts', async () => {
    render(<DashboardPage />);

    await waitFor(() => {
      expect(screen.getByText('2 jatuh tempo')).toBeInTheDocument();
      expect(screen.getByText('1 jatuh tempo')).toBeInTheDocument();
    });
  });

  // P1-10b: Overdue giros alert
  it('should show overdue giros section when data present', async () => {
    mockGetDashboardData.mockResolvedValue({
      ...baseDashboardData,
      overdueGiros: [
        { id: 'g1', giroNumber: 'GR-OVERDUE-001', amount: 1000000, dueDate: '2026-02-01', customerName: 'Customer A' },
        { id: 'g2', giroNumber: 'GR-OVERDUE-002', amount: 500000, dueDate: '2026-02-03', customerName: 'Customer B' },
      ],
    });

    render(<DashboardPage />);

    await waitFor(() => {
      expect(screen.getByText(/Giro Jatuh Tempo.*Overdue/i)).toBeInTheDocument();
    });

    // Check overdue giro numbers appear
    expect(screen.getByText('GR-OVERDUE-001')).toBeInTheDocument();
    expect(screen.getByText('GR-OVERDUE-002')).toBeInTheDocument();
  });

  it('should not show overdue giros section when no overdue giros', async () => {
    mockGetDashboardData.mockResolvedValue({
      ...baseDashboardData,
      overdueGiros: [],
    });

    render(<DashboardPage />);

    await waitFor(() => {
      expect(screen.getByText('Dashboard')).toBeInTheDocument();
    });

    expect(screen.queryByText(/Giro Jatuh Tempo.*Overdue/i)).not.toBeInTheDocument();
  });
});
