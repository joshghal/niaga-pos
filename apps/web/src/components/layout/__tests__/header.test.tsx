import React from 'react';
import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { UserRole } from '@kompres/shared';
import { renderWithProviders } from '@/test/helpers';
import { useAuthStore } from '@/hooks/use-auth';
import { Header } from '../header';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
}));

jest.mock('@/services/auth.service', () => ({
  authService: { logout: jest.fn().mockResolvedValue(undefined) },
}));

describe('Header', () => {
  beforeEach(() => {
    useAuthStore.getState().setAuth({
      user: { id: '1', uid: 'admin', fullName: 'Administrator', role: UserRole.SUPER_ADMIN },
      accessToken: 'token',
    });
  });

  afterEach(() => {
    act(() => {
      useAuthStore.getState().logout();
    });
  });

  it('displays current operator name', () => {
    renderWithProviders(<Header />);
    expect(screen.getByText('Administrator')).toBeInTheDocument();
  });

  it('displays operator role badge', () => {
    renderWithProviders(<Header />);
    expect(screen.getByText('Super Admin')).toBeInTheDocument();
  });

  it('renders logout button', () => {
    renderWithProviders(<Header />);
    expect(screen.getByRole('button', { name: /keluar/i })).toBeInTheDocument();
  });

  it('logout button calls auth.logout()', async () => {
    const user = userEvent.setup();
    renderWithProviders(<Header />);

    await user.click(screen.getByRole('button', { name: /keluar/i }));

    expect(useAuthStore.getState().isAuthenticated).toBe(false);
  });
});
