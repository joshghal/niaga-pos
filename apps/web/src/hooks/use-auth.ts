import { create } from 'zustand';
import type { UserRole } from '@kompres/shared';

interface AuthUser {
  id: string;
  uid: string;
  fullName: string;
  role: UserRole;
}

interface AuthState {
  user: AuthUser | null;
  accessToken: string | null;
  refreshToken: string | null;
  isAuthenticated: boolean;
  setAuth: (params: { user: AuthUser; accessToken: string; refreshToken?: string }) => void;
  setAccessToken: (token: string) => void;
  logout: () => void;
  hasRole: (role: UserRole | UserRole[]) => boolean;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  accessToken: null,
  refreshToken: null,
  isAuthenticated: false,

  setAuth: ({ user, accessToken, refreshToken }) =>
    set({ user, accessToken, refreshToken: refreshToken || null, isAuthenticated: true }),

  setAccessToken: (token: string) =>
    set({ accessToken: token }),

  logout: () =>
    set({ user: null, accessToken: null, refreshToken: null, isAuthenticated: false }),

  hasRole: (role: UserRole | UserRole[]) => {
    const { user } = get();
    if (!user) return false;
    if (Array.isArray(role)) return role.includes(user.role);
    return user.role === role;
  },
}));
