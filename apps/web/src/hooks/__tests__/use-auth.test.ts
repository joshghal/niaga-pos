import { UserRole } from '@kompres/shared';
import { useAuthStore } from '../use-auth';

describe('useAuthStore', () => {
  beforeEach(() => {
    useAuthStore.getState().logout();
  });

  it('starts with isAuthenticated: false, user: null', () => {
    const state = useAuthStore.getState();
    expect(state.isAuthenticated).toBe(false);
    expect(state.user).toBeNull();
  });

  it('setAuth() stores user and accessToken', () => {
    useAuthStore.getState().setAuth({
      user: { id: '1', uid: 'admin', fullName: 'Admin', role: UserRole.SUPER_ADMIN },
      accessToken: 'token-123',
    });

    const state = useAuthStore.getState();
    expect(state.user?.uid).toBe('admin');
    expect(state.accessToken).toBe('token-123');
  });

  it('setAuth() sets isAuthenticated to true', () => {
    useAuthStore.getState().setAuth({
      user: { id: '1', uid: 'admin', fullName: 'Admin', role: UserRole.SUPER_ADMIN },
      accessToken: 'token-123',
    });

    expect(useAuthStore.getState().isAuthenticated).toBe(true);
  });

  it('logout() clears user, token, and sets isAuthenticated false', () => {
    useAuthStore.getState().setAuth({
      user: { id: '1', uid: 'admin', fullName: 'Admin', role: UserRole.SUPER_ADMIN },
      accessToken: 'token-123',
    });
    useAuthStore.getState().logout();

    const state = useAuthStore.getState();
    expect(state.isAuthenticated).toBe(false);
    expect(state.user).toBeNull();
    expect(state.accessToken).toBeNull();
  });

  it('hasRole() returns true for matching role', () => {
    useAuthStore.getState().setAuth({
      user: { id: '1', uid: 'admin', fullName: 'Admin', role: UserRole.SUPER_ADMIN },
      accessToken: 'token-123',
    });

    expect(useAuthStore.getState().hasRole(UserRole.SUPER_ADMIN)).toBe(true);
  });

  it('hasRole() returns false for non-matching role', () => {
    useAuthStore.getState().setAuth({
      user: { id: '1', uid: 'kasir', fullName: 'Kasir', role: UserRole.CASHIER },
      accessToken: 'token-123',
    });

    expect(useAuthStore.getState().hasRole(UserRole.SUPER_ADMIN)).toBe(false);
  });

  it('hasRole() accepts array of roles', () => {
    useAuthStore.getState().setAuth({
      user: { id: '1', uid: 'admin', fullName: 'Admin', role: UserRole.ADMIN },
      accessToken: 'token-123',
    });

    expect(useAuthStore.getState().hasRole([UserRole.SUPER_ADMIN, UserRole.ADMIN])).toBe(true);
    expect(useAuthStore.getState().hasRole([UserRole.CASHIER, UserRole.WAREHOUSE])).toBe(false);
  });

  it('setAccessToken() updates only the token', () => {
    useAuthStore.getState().setAuth({
      user: { id: '1', uid: 'admin', fullName: 'Admin', role: UserRole.SUPER_ADMIN },
      accessToken: 'old-token',
    });
    useAuthStore.getState().setAccessToken('new-token');

    const state = useAuthStore.getState();
    expect(state.accessToken).toBe('new-token');
    expect(state.user?.uid).toBe('admin');
  });

  it('stores refreshToken on login', () => {
    const { setAuth } = useAuthStore.getState();
    setAuth({
      user: { id: '1', uid: 'admin', fullName: 'Admin', role: UserRole.SUPER_ADMIN },
      accessToken: 'token123',
      refreshToken: 'refresh456'
    });
    expect(useAuthStore.getState().refreshToken).toBe('refresh456');
  });

  it('clears refreshToken on logout', () => {
    const { setAuth, logout } = useAuthStore.getState();
    setAuth({
      user: { id: '1', uid: 'admin', fullName: 'Admin', role: UserRole.SUPER_ADMIN },
      accessToken: 'token123',
      refreshToken: 'refresh456'
    });
    logout();
    expect(useAuthStore.getState().refreshToken).toBeNull();
  });
});
