import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import UsersPage from '../page';

jest.mock('sonner', () => ({
  toast: { success: jest.fn(), error: jest.fn() },
}));

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
  usePathname: () => '/settings/users',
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

const mockGetUsers = jest.fn();
const mockCreateUser = jest.fn();
const mockUpdateUser = jest.fn();
const mockDeleteUser = jest.fn();
const mockResetPassword = jest.fn();

jest.mock('@/services/users.service', () => ({
  usersService: {
    getUsers: (...args: any[]) => mockGetUsers(...args),
    createUser: (...args: any[]) => mockCreateUser(...args),
    updateUser: (...args: any[]) => mockUpdateUser(...args),
    deleteUser: (...args: any[]) => mockDeleteUser(...args),
    resetPassword: (...args: any[]) => mockResetPassword(...args),
  },
}));

const mockUsers = [
  { id: 'u1', uid: 'admin', fullName: 'Admin User', role: 'super_admin', isActive: true, lastLoginAt: '2026-02-10T10:00:00Z', createdAt: '2026-01-01', updatedAt: '2026-01-01' },
  { id: 'u2', uid: 'cashier1', fullName: 'Cashier One', role: 'cashier', isActive: true, lastLoginAt: null, createdAt: '2026-01-01', updatedAt: '2026-01-01' },
  { id: 'u3', uid: 'viewer1', fullName: 'Viewer One', role: 'viewer', isActive: false, lastLoginAt: null, createdAt: '2026-01-01', updatedAt: '2026-01-01' },
];

describe('UsersPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetUsers.mockResolvedValue({
      data: mockUsers,
      meta: { total: 3, page: 1, limit: 20, totalPages: 1 },
    });
    mockCreateUser.mockResolvedValue({
      message: 'User berhasil ditambahkan',
      data: { id: 'u4', uid: 'newuser', fullName: 'New User', role: 'cashier', isActive: true },
    });
    mockDeleteUser.mockResolvedValue({ message: 'User berhasil dinonaktifkan' });
    mockResetPassword.mockResolvedValue({ message: 'Password berhasil direset' });
  });

  it('renders the page title', async () => {
    render(<UsersPage />);
    expect(screen.getByText('Manajemen Pengguna')).toBeInTheDocument();
  });

  it('loads and displays users in table', async () => {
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

  it('shows active/inactive status badges', async () => {
    render(<UsersPage />);

    await waitFor(() => {
      const activeLabels = screen.getAllByText('Aktif');
      const inactiveLabels = screen.getAllByText('Nonaktif');
      expect(activeLabels.length).toBeGreaterThanOrEqual(2);
      expect(inactiveLabels.length).toBeGreaterThanOrEqual(1);
    });
  });

  it('deactivate user via delete confirmation', async () => {
    render(<UsersPage />);

    await waitFor(() => {
      expect(screen.getByText('Cashier One')).toBeInTheDocument();
    });

    // Select a user row by clicking on it
    fireEvent.click(screen.getByText('Cashier One'));

    // Find and click the delete button
    const deleteBtn = screen.getByRole('button', { name: /hapus/i });
    if (deleteBtn) {
      fireEvent.click(deleteBtn);

      await waitFor(() => {
        expect(screen.getByText('Nonaktifkan User')).toBeInTheDocument();
      });

      // Confirm deactivation
      const confirmBtn = screen.getByRole('button', { name: /nonaktifkan/i });
      fireEvent.click(confirmBtn);

      await waitFor(() => {
        expect(mockDeleteUser).toHaveBeenCalledWith('u2', 'test-token');
      });
    }
  });
});
