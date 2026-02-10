import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/helpers';
import LoginPage from '../page';

const API_URL = 'http://localhost:3001';

// Mock next/navigation
const mockPush = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush, replace: jest.fn() }),
}));

describe('Login Page', () => {
  beforeEach(() => {
    mockPush.mockClear();
  });

  it('renders uid and password inputs with Indonesian labels', () => {
    renderWithProviders(<LoginPage />);
    expect(screen.getByLabelText(/User ID/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Password/i)).toBeInTheDocument();
  });

  it('renders "Masuk" submit button', () => {
    renderWithProviders(<LoginPage />);
    expect(screen.getByRole('button', { name: /masuk/i })).toBeInTheDocument();
  });

  it('auto-focuses the uid input on mount', () => {
    renderWithProviders(<LoginPage />);
    expect(screen.getByLabelText(/User ID/i)).toHaveFocus();
  });

  it('shows validation error for empty uid on submit', async () => {
    const user = userEvent.setup();
    renderWithProviders(<LoginPage />);

    await user.click(screen.getByRole('button', { name: /masuk/i }));

    await waitFor(() => {
      expect(screen.getByText(/User ID wajib diisi/i)).toBeInTheDocument();
    });
  });

  it('shows validation error for empty password on submit', async () => {
    const user = userEvent.setup();
    renderWithProviders(<LoginPage />);

    await user.type(screen.getByLabelText(/User ID/i), 'admin');
    await user.click(screen.getByRole('button', { name: /masuk/i }));

    await waitFor(() => {
      expect(screen.getByText(/Password wajib diisi/i)).toBeInTheDocument();
    });
  });

  it('calls login API with form values on submit', async () => {
    let receivedBody: any;
    server.use(
      http.post(`${API_URL}/api/auth/login`, async ({ request }) => {
        receivedBody = await request.json();
        return HttpResponse.json({
          accessToken: 'token',
          refreshToken: 'refresh',
          user: { id: '1', uid: 'admin', fullName: 'Admin', role: 'super_admin' },
        });
      })
    );

    const user = userEvent.setup();
    renderWithProviders(<LoginPage />);

    await user.type(screen.getByLabelText(/User ID/i), 'admin');
    await user.type(screen.getByLabelText(/Password/i), 'admin123');
    await user.click(screen.getByRole('button', { name: /masuk/i }));

    await waitFor(() => {
      expect(receivedBody).toEqual({ uid: 'admin', password: 'admin123' });
    });
  });

  it('displays API error message on login failure', async () => {
    server.use(
      http.post(`${API_URL}/api/auth/login`, () => {
        return HttpResponse.json(
          { statusCode: 401, message: 'UID atau password salah' },
          { status: 401 }
        );
      })
    );

    const user = userEvent.setup();
    renderWithProviders(<LoginPage />);

    await user.type(screen.getByLabelText(/User ID/i), 'wrong');
    await user.type(screen.getByLabelText(/Password/i), 'wrong');
    await user.click(screen.getByRole('button', { name: /masuk/i }));

    await waitFor(() => {
      expect(screen.getByText(/UID atau password salah/i)).toBeInTheDocument();
    });
  });
});
