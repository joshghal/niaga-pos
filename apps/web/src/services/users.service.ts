import { apiClient } from '@/lib/api-client';
import type { PaginatedResult } from '@kompres/shared';

export interface User {
  id: string;
  uid: string;
  fullName: string;
  role: string;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateUserData {
  uid: string;
  fullName: string;
  password: string;
  role: string;
  isActive?: boolean;
}

export interface UpdateUserData {
  fullName?: string;
  role?: string;
  isActive?: boolean;
}

export interface PermissionOverride {
  id: number;
  resource: string;
  action: string;
  granted: boolean;
}

export const usersService = {
  async getUsers(params?: { page?: number; limit?: number; search?: string; role?: string; isActive?: boolean }, token?: string): Promise<PaginatedResult<User>> {
    const qs = new URLSearchParams();
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    if (params?.search) qs.set('search', params.search);
    if (params?.role) qs.set('role', params.role);
    if (params?.isActive !== undefined) qs.set('isActive', String(params.isActive));
    return apiClient.get<PaginatedResult<User>>(`/users?${qs.toString()}`, { token });
  },

  async getUser(id: string, token?: string): Promise<{ data: User }> {
    return apiClient.get<{ data: User }>(`/users/${id}`, { token });
  },

  async createUser(data: CreateUserData, token?: string): Promise<{ message: string; data: User }> {
    return apiClient.post<{ message: string; data: User }>('/users', data, { token });
  },

  async updateUser(id: string, data: UpdateUserData, token?: string): Promise<{ message: string; data: User }> {
    return apiClient.put<{ message: string; data: User }>(`/users/${id}`, data, { token });
  },

  async resetPassword(id: string, newPassword: string, token?: string): Promise<{ message: string }> {
    return apiClient.put<{ message: string }>(`/users/${id}/reset-password`, { newPassword }, { token });
  },

  async deleteUser(id: string, token?: string): Promise<{ message: string }> {
    return apiClient.delete<{ message: string }>(`/users/${id}`, undefined, { token });
  },

  async getPermissions(id: string, token?: string): Promise<{ data: PermissionOverride[] }> {
    return apiClient.get<{ data: PermissionOverride[] }>(`/users/${id}/permissions`, { token });
  },

  async updatePermissions(
    id: string,
    permissions: Array<{ resource: string; action: string; granted: boolean }>,
    token?: string,
  ): Promise<{ message: string; data: PermissionOverride[] }> {
    return apiClient.put<{ message: string; data: PermissionOverride[] }>(
      `/users/${id}/permissions`,
      { permissions },
      { token },
    );
  },
};
