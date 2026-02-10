import { http, HttpResponse } from 'msw';
import { server } from '@/test/msw/server';
import { authService } from '../auth.service';

const API_URL = 'http://localhost:3001';

describe('AuthService', () => {
  it('login() sends POST /api/auth/login with uid and password', async () => {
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

    await authService.login({ uid: 'admin', password: 'admin123' });
    expect(receivedBody).toEqual({ uid: 'admin', password: 'admin123' });
  });

  it('login() returns user, accessToken, refreshToken on success', async () => {
    server.use(
      http.post(`${API_URL}/api/auth/login`, () => {
        return HttpResponse.json({
          accessToken: 'access-123',
          refreshToken: 'refresh-456',
          user: { id: '1', uid: 'admin', fullName: 'Administrator', role: 'super_admin' },
        });
      })
    );

    const result = await authService.login({ uid: 'admin', password: 'admin123' });
    expect(result.accessToken).toBe('access-123');
    expect(result.refreshToken).toBe('refresh-456');
    expect(result.user.uid).toBe('admin');
  });

  it('login() throws on invalid credentials (401)', async () => {
    server.use(
      http.post(`${API_URL}/api/auth/login`, () => {
        return HttpResponse.json(
          { statusCode: 401, message: 'UID atau password salah' },
          { status: 401 }
        );
      })
    );

    await expect(
      authService.login({ uid: 'wrong', password: 'wrong' })
    ).rejects.toMatchObject({ statusCode: 401 });
  });

  it('refresh() sends POST /api/auth/refresh', async () => {
    let receivedBody: any;
    server.use(
      http.post(`${API_URL}/api/auth/refresh`, async ({ request }) => {
        receivedBody = await request.json();
        return HttpResponse.json({ accessToken: 'new-token' });
      })
    );

    await authService.refresh('old-refresh-token');
    expect(receivedBody).toEqual({ refreshToken: 'old-refresh-token' });
  });

  it('logout() sends POST /api/auth/logout', async () => {
    let called = false;
    server.use(
      http.post(`${API_URL}/api/auth/logout`, () => {
        called = true;
        return HttpResponse.json({ message: 'Logged out' });
      })
    );

    await authService.logout('some-token');
    expect(called).toBe(true);
  });
});
