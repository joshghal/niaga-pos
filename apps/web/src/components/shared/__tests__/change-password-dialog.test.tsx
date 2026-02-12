import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import { ChangePasswordDialog } from '../change-password-dialog';

jest.mock('sonner', () => ({
  toast: { success: jest.fn(), error: jest.fn() },
}));

const mockReplace = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace: mockReplace }),
  usePathname: () => '/',
}));

const mockLogout = jest.fn();
jest.mock('@/hooks/use-auth', () => ({
  useAuthStore: Object.assign(
    jest.fn((selector?: any) => {
      const state = {
        accessToken: 'test-token',
        user: { id: '1', uid: 'admin', fullName: 'Admin', role: 'super_admin' },
        isAuthenticated: true,
        logout: mockLogout,
      };
      return selector ? selector(state) : state;
    }),
    {
      getState: () => ({ accessToken: 'test-token', logout: mockLogout }),
      setState: jest.fn(),
      subscribe: jest.fn(),
    },
  ),
}));

const mockChangePassword = jest.fn();
jest.mock('@/services/auth.service', () => ({
  authService: {
    changePassword: (...args: any[]) => mockChangePassword(...args),
  },
}));

describe('ChangePasswordDialog', () => {
  const onOpenChange = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    mockChangePassword.mockResolvedValue({ message: 'OK' });
  });

  it('renders form fields when open', () => {
    render(<ChangePasswordDialog open={true} onOpenChange={onOpenChange} />);

    expect(screen.getByText('Ubah Password')).toBeInTheDocument();
    expect(screen.getByLabelText('Password Lama')).toBeInTheDocument();
    expect(screen.getByLabelText('Password Baru')).toBeInTheDocument();
    expect(screen.getByLabelText('Konfirmasi Password Baru')).toBeInTheDocument();
  });

  it('shows error when passwords do not match', async () => {
    render(<ChangePasswordDialog open={true} onOpenChange={onOpenChange} />);

    const oldPw = screen.getByLabelText('Password Lama');
    const newPw = screen.getByLabelText('Password Baru');
    const confirmPw = screen.getByLabelText('Konfirmasi Password Baru');

    await userEvent.type(oldPw, 'oldpass');
    await userEvent.type(newPw, 'newpass1');
    await userEvent.type(confirmPw, 'newpass2');

    const submitBtn = screen.getByRole('button', { name: /simpan/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByText('Password baru tidak cocok')).toBeInTheDocument();
    });

    expect(mockChangePassword).not.toHaveBeenCalled();
  });

  it('shows error when password is too short', async () => {
    render(<ChangePasswordDialog open={true} onOpenChange={onOpenChange} />);

    const oldPw = screen.getByLabelText('Password Lama');
    const newPw = screen.getByLabelText('Password Baru');
    const confirmPw = screen.getByLabelText('Konfirmasi Password Baru');

    await userEvent.type(oldPw, 'old');
    await userEvent.type(newPw, 'ab');
    await userEvent.type(confirmPw, 'ab');

    const submitBtn = screen.getByRole('button', { name: /simpan/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByText('Password minimal 4 karakter')).toBeInTheDocument();
    });
  });

  it('calls API and redirects on success', async () => {
    render(<ChangePasswordDialog open={true} onOpenChange={onOpenChange} />);

    const oldPw = screen.getByLabelText('Password Lama');
    const newPw = screen.getByLabelText('Password Baru');
    const confirmPw = screen.getByLabelText('Konfirmasi Password Baru');

    await userEvent.type(oldPw, 'oldpass');
    await userEvent.type(newPw, 'newpass123');
    await userEvent.type(confirmPw, 'newpass123');

    const submitBtn = screen.getByRole('button', { name: /simpan/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(mockChangePassword).toHaveBeenCalledWith('oldpass', 'newpass123', 'test-token');
    });

    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith(expect.stringContaining('berhasil'));
    });

    expect(mockLogout).toHaveBeenCalled();
    expect(mockReplace).toHaveBeenCalledWith('/login');
  });

  it('closes dialog on cancel', () => {
    render(<ChangePasswordDialog open={true} onOpenChange={onOpenChange} />);

    const cancelBtn = screen.getByRole('button', { name: /batal/i });
    fireEvent.click(cancelBtn);

    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
