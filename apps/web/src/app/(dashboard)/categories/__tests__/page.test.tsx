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

jest.mock('@/hooks/use-hotkeys', () => ({ useHotkeys: jest.fn() }));

jest.mock('@/services/categories.service', () => ({
  categoriesService: {
    getCategories: jest.fn().mockResolvedValue({
      data: [
        { id: 1, name: 'Makanan', description: 'Makanan ringan', parentId: null, _count: { products: 5, customers: 2 } },
        { id: 2, name: 'Snack', description: 'Sub-snack', parentId: 1, _count: { products: 3, customers: 0 } },
      ],
      meta: { total: 2, page: 1, limit: 20, totalPages: 1 },
    }),
    createCategory: jest.fn().mockResolvedValue({ id: 3, name: 'New' }),
    updateCategory: jest.fn().mockResolvedValue({ id: 1, name: 'Updated' }),
    deleteCategory: jest.fn().mockResolvedValue(undefined),
  },
}));

describe('CategoriesPage', () => {
  beforeEach(() => jest.clearAllMocks());

  it('renders page title', async () => {
    render(<CategoriesPage />);
    expect(screen.getByText('Data Kategori')).toBeInTheDocument();
  });

  it('renders parent category selector in the form', async () => {
    render(<CategoriesPage />);
    expect(screen.getByText('Kategori Induk')).toBeInTheDocument();
  });

  it('shows indentation for child categories', async () => {
    render(<CategoriesPage />);
    await waitFor(() => {
      expect(screen.getByText('Makanan')).toBeInTheDocument();
      // Child category shows with indent prefix
      expect(screen.getByText(/└ Snack/)).toBeInTheDocument();
    });
  });
});
