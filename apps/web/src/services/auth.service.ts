import { apiClient } from '@/lib/api-client';
import type { LoginRequest, LoginResponse } from '@kompres/shared';

export const authService = {
  async login(credentials: LoginRequest): Promise<LoginResponse> {
    return apiClient.post<LoginResponse>('/auth/login', credentials);
  },

  async refresh(refreshToken: string): Promise<{ accessToken: string }> {
    return apiClient.post<{ accessToken: string }>('/auth/refresh', { refreshToken });
  },

  async logout(token: string): Promise<void> {
    await apiClient.post('/auth/logout', undefined, { token });
  },

  async changePassword(oldPassword: string, newPassword: string, token: string): Promise<{ message: string }> {
    return apiClient.put<{ message: string }>('/auth/change-password', { oldPassword, newPassword }, { token });
  },
};
