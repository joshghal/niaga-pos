import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import SalesmanPage from '@/app/(dashboard)/salesman/page';
import { salesmanService } from '@/services/salesman.service';

jest.mock('@/services/salesman.service', () => ({
  salesmanService: {
    getSalesman: jest.fn(),
    getSalesmanById: jest.fn(),
    createSalesman: jest.fn(),
    updateSalesman: jest.fn(),
    deleteSalesman: jest.fn(),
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
  usePathname: () => '/salesman',
}));

const mockSalesman = [
  {
    id: '1',
    code: '0000',
    name: 'UMUM',
    address: '',
    phone: '',
    commissionRate: '0',
    isActive: true,
  },
  {
    id: '2',
    code: 'SAL001',
    name: 'Sales A',
    address: 'Jl. Sales A',
    phone: '0811111111',
    commissionRate: '5',
    isActive: true,
  },
];

describe('SalesmanPage', () => {
  beforeEach(() => {
    (salesmanService.getSalesman as jest.Mock).mockResolvedValue({
      data: mockSalesman,
      meta: { total: 2, page: 1, limit: 20, totalPages: 1 },
    });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('renders page with salesman table', async () => {
    render(<SalesmanPage />);

    expect(screen.getByText('Data Salesman')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('UMUM')).toBeInTheDocument();
      expect(screen.getByText('Sales A')).toBeInTheDocument();
    });
  });

  it('handles add and save salesman', async () => {
    (salesmanService.createSalesman as jest.Mock).mockResolvedValue({ id: '3', code: 'SAL002' });

    render(<SalesmanPage />);

    await waitFor(() => {
      expect(screen.getByText('Sales A')).toBeInTheDocument();
    });

    // Click Tambah
    const addButton = screen.getByText('Tambah');
    fireEvent.click(addButton);

    // Fill form
    fireEvent.change(screen.getByLabelText(/Kode Salesman/i), { target: { value: 'SAL002' } });
    fireEvent.change(screen.getByLabelText(/Nama Salesman/i), { target: { value: 'Sales B' } });
    fireEvent.change(screen.getByLabelText(/Komisi/i), { target: { value: '7.5' } });

    // Click Simpan
    const saveButton = screen.getByText('Simpan');
    fireEvent.click(saveButton);

    await waitFor(() => {
      expect(salesmanService.createSalesman).toHaveBeenCalledWith(
        expect.objectContaining({
          code: 'SAL002',
          name: 'Sales B',
          commissionRate: '7.5',
        }),
        'test-token',
      );
    });
  });

  it('protects UMUM salesman from deletion', async () => {
    render(<SalesmanPage />);

    await waitFor(() => {
      expect(screen.getByText('UMUM')).toBeInTheDocument();
    });

    // Select UMUM row
    const row = screen.getByText('UMUM').closest('tr');
    if (row) fireEvent.click(row);

    // Wait for form to fill
    await waitFor(() => {
      const codeInput = screen.getByLabelText(/Kode Salesman/i) as HTMLInputElement;
      expect(codeInput.value).toBe('0000');
    });

    // Delete button should be disabled
    const deleteButton = screen.getByText('Hapus');
    expect(deleteButton).toBeDisabled();
  });

  it('displays warning message for UMUM salesman', async () => {
    render(<SalesmanPage />);

    await waitFor(() => {
      expect(screen.getByText('UMUM')).toBeInTheDocument();
    });

    // Select UMUM row
    const row = screen.getByText('UMUM').closest('tr');
    if (row) fireEvent.click(row);

    await waitFor(() => {
      expect(screen.getByText(/Salesman UMUM \(0000\) tidak dapat dihapus/i)).toBeInTheDocument();
    });
  });
});
