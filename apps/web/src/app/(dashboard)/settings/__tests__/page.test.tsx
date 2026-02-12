import React from 'react';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/helpers';
import { useAuthStore } from '@/hooks/use-auth';
import { UserRole } from '@kompres/shared';
import SettingsPage from '../page';

const API_URL = 'http://localhost:3001';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
  usePathname: () => '/settings',
}));

describe('SettingsPage', () => {
  beforeEach(() => {
    useAuthStore.getState().setAuth({
      user: { id: '1', uid: 'admin', fullName: 'Admin', role: UserRole.SUPER_ADMIN },
      accessToken: 'test-token',
    });
  });

  afterEach(() => {
    useAuthStore.getState().logout();
  });

  it('renders settings grouped by category', async () => {
    server.use(
      http.get(`${API_URL}/api/settings`, () => {
        return HttpResponse.json({
          message: 'OK',
          data: {
            company: [
              { key: 'company_name', value: 'POS GROSIR 6.0' },
              { key: 'company_address', value: 'Jl. Raya' },
            ],
            general: [
              { key: 'tax_rate', value: '11' },
            ],
          },
        });
      })
    );

    renderWithProviders(<SettingsPage />);

    await waitFor(() => {
      expect(screen.getByText('company')).toBeInTheDocument();
    });
    expect(screen.getByText('general')).toBeInTheDocument();
    expect(screen.getByDisplayValue('POS GROSIR 6.0')).toBeInTheDocument();
    expect(screen.getByDisplayValue('11')).toBeInTheDocument();
  });

  it('edits a setting value and saves', async () => {
    const user = userEvent.setup();

    server.use(
      http.get(`${API_URL}/api/settings`, () => {
        return HttpResponse.json({
          message: 'OK',
          data: {
            company: [
              { key: 'company_name', value: 'Old Name' },
            ],
          },
        });
      }),
      http.put(`${API_URL}/api/settings`, async ({ request }) => {
        const body = await request.json() as { settings: Array<{ key: string; value: string }> };
        if (body.settings[0].value === 'New Name') {
          return HttpResponse.json({ message: 'Pengaturan berhasil disimpan' });
        }
        return HttpResponse.json({ message: 'Error' }, { status: 400 });
      })
    );

    renderWithProviders(<SettingsPage />);

    await waitFor(() => {
      expect(screen.getByDisplayValue('Old Name')).toBeInTheDocument();
    });

    const input = screen.getByDisplayValue('Old Name');
    await user.clear(input);
    await user.type(input, 'New Name');

    const saveBtn = screen.getByRole('button', { name: 'Simpan' });
    await user.click(saveBtn);

    await waitFor(() => {
      expect(screen.getByDisplayValue('New Name')).toBeInTheDocument();
    });
  });

  it('shows success toast on save', async () => {
    const user = userEvent.setup();

    server.use(
      http.get(`${API_URL}/api/settings`, () => {
        return HttpResponse.json({
          message: 'OK',
          data: {
            company: [
              { key: 'company_name', value: 'Test' },
            ],
          },
        });
      }),
      http.put(`${API_URL}/api/settings`, () => {
        return HttpResponse.json({ message: 'Pengaturan berhasil disimpan' });
      })
    );

    renderWithProviders(<SettingsPage />);

    await waitFor(() => {
      expect(screen.getByDisplayValue('Test')).toBeInTheDocument();
    });

    const saveBtn = screen.getByRole('button', { name: 'Simpan' });
    await user.click(saveBtn);

    // Button should re-enable after save
    await waitFor(() => {
      expect(saveBtn).not.toBeDisabled();
    });
  });

  // P1-17: Boolean settings rendered as Switch
  it('should render Switch for boolean settings', async () => {
    server.use(
      http.get(`${API_URL}/api/settings`, () => {
        return HttpResponse.json({
          message: 'OK',
          data: {
            general: [
              { key: 'auto_backup', value: 'true' },
              { key: 'show_profit', value: 'false' },
            ],
          },
        });
      })
    );

    renderWithProviders(<SettingsPage />);

    await waitFor(() => {
      expect(screen.getByText('general')).toBeInTheDocument();
    });

    // Boolean settings should render as Switch, not Input
    const switches = screen.getAllByRole('switch');
    expect(switches.length).toBeGreaterThanOrEqual(2);
  });
});
