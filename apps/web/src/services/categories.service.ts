import { apiClient } from '@/lib/api-client';
import type { PaginationQuery, PaginatedResult } from '@kompres/shared';

export interface Category {
  id: number;
  name: string;
  description?: string;
  parentId?: number | null;
  parent?: { id: number; name: string } | null;
  _count?: { products?: number; customers?: number };
}

export const categoriesService = {
  async getCategories(params?: PaginationQuery, token?: string): Promise<PaginatedResult<Category>> {
    const qs = new URLSearchParams();
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    if (params?.search) qs.set('search', params.search);
    const res = await apiClient.get<{ message: string; data: Category[]; meta: PaginatedResult<Category>['meta'] }>(
      `/categories?${qs.toString()}`,
      { token },
    );
    return { data: res.data, meta: res.meta };
  },

  async getCategory(id: number, token?: string): Promise<Category> {
    const res = await apiClient.get<{ message: string; data: Category }>(`/categories/${id}`, { token });
    return res.data;
  },

  async createCategory(data: { name: string; description?: string }, token?: string): Promise<Category> {
    const res = await apiClient.post<{ message: string; data: Category }>('/categories', data, { token });
    return res.data;
  },

  async updateCategory(id: number, data: { name: string; description?: string }, token?: string): Promise<Category> {
    const res = await apiClient.put<{ message: string; data: Category }>(`/categories/${id}`, data, { token });
    return res.data;
  },

  async deleteCategory(id: number, token?: string): Promise<void> {
    await apiClient.delete(`/categories/${id}`, undefined, { token });
  },
};
