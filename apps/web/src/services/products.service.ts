import { apiClient } from '@/lib/api-client';
import type { PaginationQuery, PaginatedResult } from '@kompres/shared';

export interface Product {
  id: string;
  code: string;
  barcode: string;
  name: string;
  unit: string;
  costPrice: string;
  sellPrice1: string;
  sellPrice2?: string;
  sellPrice3?: string;
  stockActual: number;
  taxRate?: number;
}

export const productsService = {
  async getProducts(params?: PaginationQuery, token?: string): Promise<PaginatedResult<Product>> {
    const qs = new URLSearchParams();
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    if (params?.search) qs.set('search', params.search);
    return apiClient.get<PaginatedResult<Product>>(`/products?${qs.toString()}`, { token });
  },

  async lookupProduct(barcode: string, token?: string): Promise<Product> {
    const res = await apiClient.get<{ message: string; data: Product }>(`/products/lookup?barcode=${encodeURIComponent(barcode)}`, { token });
    return res.data;
  },
};
