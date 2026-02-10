import React from 'react';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { UserRole } from '@kompres/shared';
import { renderWithProviders } from '@/test/helpers';
import { useAuthStore } from '@/hooks/use-auth';
import { Sidebar } from '../sidebar';

// Mock next/navigation
const mockPathname = jest.fn().mockReturnValue('/pos');
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn() }),
  usePathname: () => mockPathname(),
}));

function setupAuth(role: UserRole) {
  useAuthStore.getState().setAuth({
    user: { id: '1', uid: 'test', fullName: 'Test User', role },
    accessToken: 'token',
  });
}

describe('Sidebar', () => {
  beforeEach(() => {
    useAuthStore.getState().logout();
    mockPathname.mockReturnValue('/pos');
  });

  it('renders "POS GROSIR 6.0" title', () => {
    setupAuth(UserRole.SUPER_ADMIN);
    renderWithProviders(<Sidebar />);
    expect(screen.getByText('POS GROSIR 6.0')).toBeInTheDocument();
  });

  it('renders all nav items for super_admin role', () => {
    setupAuth(UserRole.SUPER_ADMIN);
    renderWithProviders(<Sidebar />);
    expect(screen.getByText('Penjualan')).toBeInTheDocument();
    expect(screen.getByText('Pembelian')).toBeInTheDocument();
    expect(screen.getByText('Pelanggan')).toBeInTheDocument();
    expect(screen.getByText('Supplier')).toBeInTheDocument();
    expect(screen.getByText('Barang')).toBeInTheDocument();
    expect(screen.getByText('Pembayaran')).toBeInTheDocument();
    expect(screen.getByText('Keuangan')).toBeInTheDocument();
    expect(screen.getByText('Gudang')).toBeInTheDocument();
    expect(screen.getByText('Laporan')).toBeInTheDocument();
    expect(screen.getByText('Pengaturan')).toBeInTheDocument();
  });

  it('renders only cashier-permitted items for cashier role', () => {
    setupAuth(UserRole.CASHIER);
    renderWithProviders(<Sidebar />);
    expect(screen.getByText('Penjualan')).toBeInTheDocument();
    expect(screen.getByText('Pelanggan')).toBeInTheDocument();
    expect(screen.queryByText('Pengaturan')).not.toBeInTheDocument();
  });

  it('renders only warehouse-permitted items for warehouse role', () => {
    setupAuth(UserRole.WAREHOUSE);
    renderWithProviders(<Sidebar />);
    expect(screen.getByText('Gudang')).toBeInTheDocument();
    expect(screen.getByText('Barang')).toBeInTheDocument();
    expect(screen.queryByText('Penjualan')).not.toBeInTheDocument();
  });

  it('hides admin-only items for viewer role', () => {
    setupAuth(UserRole.VIEWER);
    renderWithProviders(<Sidebar />);
    expect(screen.queryByText('Pengaturan')).not.toBeInTheDocument();
    expect(screen.getByText('Laporan')).toBeInTheDocument();
  });

  it('highlights the active route', () => {
    setupAuth(UserRole.SUPER_ADMIN);
    mockPathname.mockReturnValue('/pos');
    renderWithProviders(<Sidebar />);
    const activeLink = screen.getByText('Penjualan').closest('a');
    expect(activeLink).toHaveAttribute('data-active', 'true');
  });

  it('nav items have correct href', () => {
    setupAuth(UserRole.SUPER_ADMIN);
    renderWithProviders(<Sidebar />);
    const posLink = screen.getByText('Penjualan').closest('a');
    expect(posLink).toHaveAttribute('href', '/pos');
  });
});
