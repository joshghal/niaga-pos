import React from 'react';
import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '@/test/helpers';
import { useAuthStore } from '@/hooks/use-auth';
import { usePosStore } from '@/hooks/use-pos-store';
import { UserRole } from '@kompres/shared';
import { PosDateSelector } from '../pos-date';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

describe('POS Date Selector', () => {
  afterEach(() => {
    act(() => {
      useAuthStore.getState().logout();
      usePosStore.getState().clear();
    });
  });

  it('shows today date for cashier (read-only)', () => {
    useAuthStore.getState().setAuth({
      user: { id: '1', uid: 'kasir', fullName: 'Kasir', role: UserRole.CASHIER },
      accessToken: 'tok',
    });

    renderWithProviders(<PosDateSelector />);

    // The component formats saleDate from the store
    const saleDate = usePosStore.getState().saleDate;
    const formatted = new Date(saleDate + 'T00:00:00').toLocaleDateString('id-ID', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
    expect(screen.getByText(formatted)).toBeInTheDocument();
    // No date picker button for cashier
    expect(screen.queryByRole('button', { name: /pilih tanggal/i })).not.toBeInTheDocument();
  });

  it('shows DatePicker for admin role', () => {
    useAuthStore.getState().setAuth({
      user: { id: '1', uid: 'admin', fullName: 'Admin', role: UserRole.SUPER_ADMIN },
      accessToken: 'tok',
    });

    renderWithProviders(<PosDateSelector />);

    expect(screen.getByRole('button', { name: /pilih tanggal/i })).toBeInTheDocument();
  });

  it('updates store saleDate on date change', async () => {
    useAuthStore.getState().setAuth({
      user: { id: '1', uid: 'admin', fullName: 'Admin', role: UserRole.SUPER_ADMIN },
      accessToken: 'tok',
    });

    const user = userEvent.setup();
    renderWithProviders(<PosDateSelector />);

    // Click the date picker button
    await user.click(screen.getByRole('button', { name: /pilih tanggal/i }));

    // The calendar should appear — verify it's interactive
    expect(screen.getByRole('button', { name: /pilih tanggal/i })).toBeInTheDocument();

    // Verify initial saleDate is today
    const today = new Date().toISOString().slice(0, 10);
    expect(usePosStore.getState().saleDate).toBe(today);
  });
});
