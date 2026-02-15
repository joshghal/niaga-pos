import { render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import CategoriesPage from '../page';

jest.mock('sonner', () => ({
  toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() },
}));

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
  usePathname: () => '/categories',
}));

jest.mock('@/lib/hotkey-config', () => ({
  getHotkeyMap: () => ({
    add: 'F2', edit: 'F3', save: 'F4', delete: 'F5',
    cancel: 'F6', print: 'F7', export: 'F8', close: 'Escape',
  }),
  DEFAULT_HOTKEY_MAP: {
    add: 'F2', edit: 'F3', save: 'F4', delete: 'F5',
    cancel: 'F6', print: 'F7', export: 'F8', close: 'Escape',
  },
  saveHotkeyMap: jest.fn(),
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

jest.mock('@/services/categories.service', () => ({
  categoriesService: {
    getCategories: jest.fn().mockResolvedValue({
      data: [
        { id: 1, code: 'MKN', name: 'Makanan', description: 'Makanan ringan', parentId: null, parent: null, _count: { products: 5, customers: 2 } },
        { id: 2, code: 'SNK', name: 'Snack', description: 'Sub-snack', parentId: 1, parent: { name: 'Makanan' }, _count: { products: 3, customers: 0 } },
      ],
      meta: { total: 2, page: 1, limit: 200, totalPages: 1 },
    }),
    createCategory: jest.fn(),
    updateCategory: jest.fn(),
    deleteCategory: jest.fn(),
  },
}));

describe('CategoriesPage', () => {
  beforeEach(() => jest.clearAllMocks());

  it('renders page title', async () => {
    render(<CategoriesPage />);
    expect(screen.getByText('Data Kelompok Barang')).toBeInTheDocument();
  });

  it('loads category data', async () => {
    const { categoriesService } = require('@/services/categories.service');
    render(<CategoriesPage />);
    await waitFor(() => {
      expect(categoriesService.getCategories).toHaveBeenCalled();
    });
  });

  it('shows column headers', () => {
    render(<CategoriesPage />);
    expect(screen.getByText('Kode')).toBeInTheDocument();
    expect(screen.getByText('Nama')).toBeInTheDocument();
    expect(screen.getByText('Induk')).toBeInTheDocument();
  });

  it('shows Tambah button in toolbar', () => {
    render(<CategoriesPage />);
    expect(screen.getByText('Tambah')).toBeInTheDocument();
  });
});
