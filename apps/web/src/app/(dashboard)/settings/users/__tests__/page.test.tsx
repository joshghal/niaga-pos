import { render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import UsersPage from '../page';

jest.mock('sonner', () => ({
  toast: { success: jest.fn(), error: jest.fn() },
}));

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
  usePathname: () => '/settings/users',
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

jest.mock('@/hooks/use-auth', () => {
  const state = {
    accessToken: 'test-token',
    user: { id: 'u1', uid: 'admin', fullName: 'Admin', role: 'super_admin' },
    isAuthenticated: true,
  };
  return {
    useAuthStore: Object.assign(
      jest.fn((selector?: any) => (selector ? selector(state) : state)),
      { getState: () => state, setState: jest.fn(), subscribe: jest.fn() },
    ),
  };
});

jest.mock('@/services/users.service', () => ({
  usersService: {
    getUsers: jest.fn().mockResolvedValue({
      data: [
        { id: 'u1', uid: 'admin', fullName: 'Admin User', role: 'super_admin', isActive: true, lastLoginAt: '2026-02-10T10:00:00Z' },
        { id: 'u2', uid: 'cashier1', fullName: 'Cashier One', role: 'cashier', isActive: true, lastLoginAt: null },
        { id: 'u3', uid: 'viewer1', fullName: 'Viewer One', role: 'viewer', isActive: false, lastLoginAt: null },
      ],
      meta: { total: 3, page: 1, limit: 50, totalPages: 1 },
    }),
    createUser: jest.fn(),
    updateUser: jest.fn(),
    deleteUser: jest.fn(),
    resetPassword: jest.fn(),
    getPermissions: jest.fn().mockResolvedValue({ data: [] }),
    updatePermissions: jest.fn(),
  },
}));

describe('UsersPage', () => {
  beforeEach(() => jest.clearAllMocks());

  it('renders the page title', async () => {
    render(<UsersPage />);
    expect(screen.getByText('Manajemen Pengguna')).toBeInTheDocument();
  });

  it('loads and displays users', async () => {
    render(<UsersPage />);
    await waitFor(() => {
      expect(screen.getByText('Admin User')).toBeInTheDocument();
      expect(screen.getByText('Cashier One')).toBeInTheDocument();
      expect(screen.getByText('Viewer One')).toBeInTheDocument();
    });
  });

  it('shows role badges', async () => {
    render(<UsersPage />);
    await waitFor(() => {
      expect(screen.getByText('Super Admin')).toBeInTheDocument();
      expect(screen.getByText('Kasir')).toBeInTheDocument();
      expect(screen.getByText('Viewer')).toBeInTheDocument();
    });
  });

  it('shows Tambah button in toolbar', () => {
    render(<UsersPage />);
    expect(screen.getByText('Tambah')).toBeInTheDocument();
  });
});
