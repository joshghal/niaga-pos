import React from 'react';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { UserRole } from '@kompres/shared';
import { renderWithProviders } from '@/test/helpers';
import { useAuthStore } from '@/hooks/use-auth';
import { useWindowStore } from '@/hooks/use-window-store';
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
    useWindowStore.setState({ windows: [], activeWindowId: null, sidebarCollapsed: false });
    mockPathname.mockReturnValue('/pos');
  });

  it('renders "POS GROSIR 6.0" title', () => {
    setupAuth(UserRole.SUPER_ADMIN);
    renderWithProviders(<Sidebar />);
    expect(screen.getByText('POS GROSIR 6.0')).toBeInTheDocument();
  });

  it('renders top-level nav items for super_admin', () => {
    setupAuth(UserRole.SUPER_ADMIN);
    renderWithProviders(<Sidebar />);
    expect(screen.getByText('Dashboard')).toBeInTheDocument();
    expect(screen.getByText('Penjualan')).toBeInTheDocument();
    expect(screen.getByText('Pembelian')).toBeInTheDocument();
    expect(screen.getByText('Master Data')).toBeInTheDocument();
    expect(screen.getByText('Retur')).toBeInTheDocument();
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
    expect(screen.queryByText('Pengaturan')).not.toBeInTheDocument();
    expect(screen.queryByText('Pembelian')).not.toBeInTheDocument();
  });

  it('renders only warehouse-permitted items for warehouse role', () => {
    setupAuth(UserRole.WAREHOUSE);
    renderWithProviders(<Sidebar />);
    expect(screen.getByText('Gudang')).toBeInTheDocument();
    expect(screen.getByText('Master Data')).toBeInTheDocument();
    expect(screen.queryByText('Penjualan')).not.toBeInTheDocument();
  });

  it('hides admin-only items for viewer role', () => {
    setupAuth(UserRole.VIEWER);
    renderWithProviders(<Sidebar />);
    expect(screen.queryByText('Pengaturan')).not.toBeInTheDocument();
    expect(screen.getByText('Laporan')).toBeInTheDocument();
  });

  it('opens window when clicking a child menu item', async () => {
    setupAuth(UserRole.SUPER_ADMIN);
    renderWithProviders(<Sidebar />);
    // First expand the Penjualan group
    await userEvent.click(screen.getByText('Penjualan'));
    // Now click Kasir (POS)
    const kasirButton = screen.getByText('Kasir (POS)');
    expect(kasirButton.closest('button')).toBeInTheDocument();
    await userEvent.click(kasirButton);
    // Window should be opened in the store
    const state = useWindowStore.getState();
    expect(state.windows.find((w) => w.route === '/pos')).toBeTruthy();
  });

  it('shows Stock Opname under Gudang for warehouse role', async () => {
    setupAuth(UserRole.WAREHOUSE);
    renderWithProviders(<Sidebar />);
    // Expand Gudang group
    await userEvent.click(screen.getByText('Gudang'));
    expect(screen.getByText('Stock Opname')).toBeInTheDocument();
    // Click opens a window
    await userEvent.click(screen.getByText('Stock Opname'));
    const state = useWindowStore.getState();
    expect(state.windows.find((w) => w.route === '/inventory/stock-opname')).toBeTruthy();
  });

  it('toggles sidebar collapse', async () => {
    setupAuth(UserRole.SUPER_ADMIN);
    const { container } = renderWithProviders(<Sidebar />);
    const aside = container.querySelector('aside');
    expect(aside).toHaveClass('w-56');
    // Click collapse button
    const collapseBtn = screen.getByTitle('Perkecil sidebar');
    await userEvent.click(collapseBtn);
    expect(aside).toHaveClass('w-14');
  });
});
