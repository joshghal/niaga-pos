import React from 'react';
import { act, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/helpers';
import { useAuthStore } from '@/hooks/use-auth';
import { UserRole } from '@kompres/shared';
import { StatusBar } from '../status-bar';

const API_URL = 'http://localhost:3001';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

describe('StatusBar', () => {
  beforeEach(() => {
    useAuthStore.getState().setAuth({
      user: { id: '1', uid: 'admin', fullName: 'Admin', role: UserRole.SUPER_ADMIN },
      accessToken: 'tok',
    });
  });

  afterEach(() => {
    act(() => {
      useAuthStore.getState().logout();
    });
  });

  it('fetches giro due-today on mount', async () => {
    let requestMade = false;
    server.use(
      http.get(`${API_URL}/api/payments/giros/due-today`, () => {
        requestMade = true;
        return HttpResponse.json({ data: [], count: 0 });
      })
    );

    renderWithProviders(<StatusBar />);

    await waitFor(() => {
      expect(requestMade).toBe(true);
    });
  });

  it('displays count badge when giros due', async () => {
    server.use(
      http.get(`${API_URL}/api/payments/giros/due-today`, () => {
        return HttpResponse.json({
          data: [{ id: 'g1' }, { id: 'g2' }, { id: 'g3' }],
          count: 3,
        });
      })
    );

    renderWithProviders(<StatusBar />);

    await waitFor(() => {
      expect(screen.getByText('3')).toBeInTheDocument();
    });
  });

  it('shows no badge when 0 giros due', async () => {
    server.use(
      http.get(`${API_URL}/api/payments/giros/due-today`, () => {
        return HttpResponse.json({ data: [], count: 0 });
      })
    );

    renderWithProviders(<StatusBar />);

    // Wait for the fetch to complete
    await waitFor(() => {
      expect(screen.getByText(/POS Grosir/i)).toBeInTheDocument();
    });

    // No count badge should be present
    expect(screen.queryByText('0')).not.toBeInTheDocument();
  });
});
