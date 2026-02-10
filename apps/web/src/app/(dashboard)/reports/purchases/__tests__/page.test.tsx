import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import PurchasesReportPage from '../page';
import { reportsService } from '@/services/reports.service';

jest.mock('@/services/reports.service', () => ({
  reportsService: {
    purchasesBySupplier: jest.fn().mockResolvedValue([]),
    purchasesByProduct: jest.fn().mockResolvedValue([]),
    purchasesDetailed: jest.fn().mockResolvedValue([]),
  },
}));

jest.mock('@/hooks/use-auth', () => ({
  useAuthStore: jest.fn((selector) =>
    selector({
      accessToken: 'test-token',
      user: { id: '1', uid: 'user', fullName: 'User', role: 'kasir' },
      isAuthenticated: true,
      hasRole: () => false,
    }),
  ),
}));

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
  usePathname: () => '/reports/purchases',
}));

describe('PurchasesReportPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders report title and filters', () => {
    render(<PurchasesReportPage />);
    expect(screen.getByText('Laporan Pembelian')).toBeInTheDocument();
    expect(screen.getByLabelText('Per Supplier')).toBeInTheDocument();
    expect(screen.getByLabelText('Per Barang')).toBeInTheDocument();
    expect(screen.getByLabelText('Detail')).toBeInTheDocument();
  });

  it('fetches supplier report by default', async () => {
    (reportsService.purchasesBySupplier as jest.Mock).mockResolvedValue([
      { key: 'S001', label: 'Supplier A', count: 3, total: 300000 },
    ]);

    render(<PurchasesReportPage />);

    fireEvent.click(screen.getByRole('button', { name: /Tampilkan/i }));

    await waitFor(() => {
      expect(reportsService.purchasesBySupplier).toHaveBeenCalledWith({
        from: expect.any(String),
        to: expect.any(String),
        token: 'test-token',
      });
    });
  });

  it('switches to product view', async () => {
    (reportsService.purchasesByProduct as jest.Mock).mockResolvedValue([]);

    render(<PurchasesReportPage />);

    fireEvent.click(screen.getByLabelText('Per Barang'));
    fireEvent.click(screen.getByRole('button', { name: /Tampilkan/i }));

    await waitFor(() => {
      expect(reportsService.purchasesByProduct).toHaveBeenCalledWith({
        from: expect.any(String),
        to: expect.any(String),
        token: 'test-token',
      });
    });
  });

  it('F7 triggers window.print()', () => {
    const printSpy = jest.spyOn(window, 'print').mockImplementation(() => {});
    render(<PurchasesReportPage />);

    fireEvent.keyDown(document, { key: 'F7' });

    expect(printSpy).toHaveBeenCalledTimes(1);
    printSpy.mockRestore();
  });

  it('fetches detailed report', async () => {
    (reportsService.purchasesDetailed as jest.Mock).mockResolvedValue([]);

    render(<PurchasesReportPage />);

    fireEvent.click(screen.getByLabelText('Detail'));
    fireEvent.click(screen.getByRole('button', { name: /Tampilkan/i }));

    await waitFor(() => {
      expect(reportsService.purchasesDetailed).toHaveBeenCalledWith({
        from: expect.any(String),
        to: expect.any(String),
        token: 'test-token',
      });
    });
  });
});
