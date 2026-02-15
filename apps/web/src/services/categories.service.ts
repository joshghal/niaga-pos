import { apiClient } from '@/lib/api-client';
import type { PaginationQuery, PaginatedResult } from '@kompres/shared';

export interface Category {
  id: number;
  code: string;
  name: string;
  description?: string;
  parentId?: number | null;
  parent?: { id: number; name: string } | null;
  _count?: { products?: number; customers?: number };
}

function flattenCategories(cats: any[]): Category[] {
  const result: Category[] = [];
  for (const cat of cats) {
    const { children, ...rest } = cat;
    result.push(rest);
    if (children && children.length > 0) {
      result.push(...flattenCategories(children));
    }
  }
  return result;
}

export const categoriesService = {
  async getCategories(params?: PaginationQuery, token?: string): Promise<PaginatedResult<Category>> {
    const res = await apiClient.get<{ message: string; data: any[] }>(
      '/categories',
      { token },
    );
    let items = flattenCategories(res.data);
    if (params?.search) {
      const q = params.search.toLowerCase();
      items = items.filter((c) => c.name.toLowerCase().includes(q));
    }
    return { data: items, meta: { total: items.length, totalPages: 1, page: 1, limit: items.length } };
  },

  async getCategory(id: number, token?: string): Promise<Category> {
    const res = await apiClient.get<{ message: string; data: Category }>(`/categories/${id}`, { token });
    return res?.data;
  },

  async createCategory(data: { code: string; name: string; description?: string; parentId?: number | null }, token?: string): Promise<Category> {
    const res = await apiClient.post<{ message: string; data: Category }>('/categories', data, { token });
    return res?.data;
  },

  async updateCategory(id: number, data: { code: string; name: string; description?: string; parentId?: number | null }, token?: string): Promise<Category> {
    const res = await apiClient.put<{ message: string; data: Category }>(`/categories/${id}`, data, { token });
    return res?.data;
  },

  async deleteCategory(id: number, token?: string): Promise<void> {
    await apiClient.delete(`/categories/${id}`, undefined, { token });
  },
};
