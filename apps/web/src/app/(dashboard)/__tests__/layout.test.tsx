import React from 'react';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { server } from '@/test/msw/server';
import { UserRole } from '@kompres/shared';
import { renderWithProviders } from '@/test/helpers';
import { useAuthStore } from '@/hooks/use-auth';
import DashboardLayout from '../layout';

const API_URL = 'http://localhost:3001';
const mockReplace = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace: mockReplace }),
  usePathname: () => '/pos',
}));

describe('Dashboard Layout', () => {
  beforeEach(() => {
    mockReplace.mockClear();
    useAuthStore.getState().logout();
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('renders sidebar and window canvas when authenticated', () => {
    useAuthStore.getState().setAuth({
      user: { id: '1', uid: 'admin', fullName: 'Admin', role: UserRole.SUPER_ADMIN },
      accessToken: 'token',
    });
    renderWithProviders(
      <DashboardLayout>
        <div>Unused children</div>
      </DashboardLayout>
    );
    expect(screen.getByText('POS GROSIR 6.0')).toBeInTheDocument();
    // Window canvas shows empty state when no windows are open
    expect(screen.getByText('Pilih menu untuk memulai')).toBeInTheDocument();
  });

  it('redirects to /login when not authenticated', () => {
    renderWithProviders(
      <DashboardLayout>
        <div>Hidden</div>
      </DashboardLayout>
    );
    expect(mockReplace).toHaveBeenCalledWith('/login');
  });

  it('shows window canvas when authenticated', () => {
    useAuthStore.getState().setAuth({
      user: { id: '1', uid: 'admin', fullName: 'Admin', role: UserRole.SUPER_ADMIN },
      accessToken: 'token',
    });
    renderWithProviders(
      <DashboardLayout>
        <div>Dashboard Content</div>
      </DashboardLayout>
    );
    // WindowCanvas should be visible instead of children
    expect(screen.getByText('Pilih menu untuk memulai')).toBeInTheDocument();
  });

  it('shows lock screen after idle timeout', () => {
    useAuthStore.getState().setAuth({
      user: { id: '1', uid: 'admin', fullName: 'Admin', role: UserRole.SUPER_ADMIN },
      accessToken: 'token',
    });
    renderWithProviders(
      <DashboardLayout>
        <div>Content</div>
      </DashboardLayout>
    );

    // Advance time past idle timeout (5 minutes)
    act(() => {
      jest.advanceTimersByTime(5 * 60 * 1000 + 100);
    });

    expect(screen.getByText('Layar Terkunci')).toBeInTheDocument();
  });

  it('unlocks on correct password', async () => {
    server.use(
      http.post(`${API_URL}/api/auth/login`, () => {
        return HttpResponse.json({
          user: { id: '1', uid: 'admin', fullName: 'Admin', role: UserRole.SUPER_ADMIN },
          accessToken: 'new-token',
          refreshToken: 'new-refresh',
        });
      })
    );

    useAuthStore.getState().setAuth({
      user: { id: '1', uid: 'admin', fullName: 'Admin', role: UserRole.SUPER_ADMIN },
      accessToken: 'token',
    });

    const { unmount } = renderWithProviders(
      <DashboardLayout>
        <div>Content</div>
      </DashboardLayout>
    );

    // Trigger idle lock
    act(() => {
      jest.advanceTimersByTime(5 * 60 * 1000 + 100);
    });

    expect(screen.getByText('Layar Terkunci')).toBeInTheDocument();

    // Switch to real timers for user interaction
    jest.useRealTimers();
    const user = userEvent.setup();

    const pwdInput = screen.getByLabelText('Password');
    await user.type(pwdInput, 'admin123');
    await user.click(screen.getByRole('button', { name: /buka/i }));

    await waitFor(() => {
      expect(screen.queryByText('Layar Terkunci')).not.toBeInTheDocument();
    });
  });
});
