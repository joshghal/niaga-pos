import { apiClient } from '@/lib/api-client';
import type { PaginationQuery, PaginatedResult } from '@kompres/shared';

export interface Product {
  id: string;
  code: string;
  barcode?: string;
  name: string;
  unit: string;
  costPrice: string;
  purchasePrice: string;
  margin: string;
  defaultDiscount: string;
  stockActual: number;
  minStock: string;
  maxStock: string;
  minSellQty: string;
  isService: boolean;
  isActive: boolean;
  isPriceLocked: boolean;
  commission: string;
  categoryId?: number;
  category?: { id: number; code: string; name: string };
  defaultSupplierId?: string;
  defaultSupplier?: { id: string; code: string; name: string };
  parentProductCode?: string;
  packQuantity?: number;
  taxRate?: number;
  imageUrl?: string;
  // Prices (from ProductPrice relation)
  prices?: ProductPrice[];
  // Legacy fields (mapped from prices)
  sellPrice1: string;
  sellPrice2?: string;
  sellPrice3?: string;
  sellPrice4?: string;
}

export interface ProductAlias {
  id: number;
  aliasCode: string;
  productId: string;
}

export interface ProductPrice {
  priceLevel: number;
  sellPrice: string;
  minQuantity: number;
}

export const productsService = {
  async getProducts(params?: PaginationQuery & { categoryId?: number; sortBy?: string; sortOrder?: 'asc' | 'desc' }, token?: string): Promise<PaginatedResult<Product>> {
    const qs = new URLSearchParams();
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    if (params?.search) qs.set('search', params.search);
    if (params?.categoryId) qs.set('categoryId', String(params.categoryId));
    if (params?.sortBy) qs.set('sortBy', params.sortBy);
    if (params?.sortOrder) qs.set('sortOrder', params.sortOrder);
    return apiClient.get<PaginatedResult<Product>>(`/products?${qs.toString()}`, { token });
  },

  async lookupProduct(barcode: string, token?: string): Promise<Product> {
    const res = await apiClient.get<{ message: string; data: Product }>(`/products/lookup?barcode=${encodeURIComponent(barcode)}`, { token });
    return res?.data;
  },

  async getProduct(id: string, token?: string): Promise<Product> {
    const res = await apiClient.get<{ message: string; data: Product }>(`/products/${id}`, { token });
    return res?.data;
  },

  async createProduct(data: Partial<Product>, token?: string): Promise<Product> {
    const res = await apiClient.post<{ message: string; data: Product }>('/products', data, { token });
    return res?.data;
  },

  async updateProduct(id: string, data: Partial<Product>, token?: string): Promise<Product> {
    const res = await apiClient.put<{ message: string; data: Product }>(`/products/${id}`, data, { token });
    return res?.data;
  },

  async deleteProduct(id: string, token?: string): Promise<void> {
    await apiClient.delete(`/products/${id}`, undefined, { token });
  },

  // Prices
  async updatePrices(id: string, prices: ProductPrice[], token?: string): Promise<void> {
    await apiClient.put(`/products/${id}/prices`, { prices }, { token });
  },

  // Aliases
  async addAlias(id: string, aliasCode: string, token?: string): Promise<ProductAlias> {
    const res = await apiClient.post<{ message: string; data: ProductAlias }>(`/products/${id}/aliases`, { aliasCode }, { token });
    return res?.data;
  },

  async deleteAlias(id: string, aliasId: number, token?: string): Promise<void> {
    await apiClient.delete(`/products/${id}/aliases/${aliasId}`, undefined, { token });
  },

  // Next auto-generated code
  async getUnits(token?: string): Promise<string[]> {
    const res = await apiClient.get<{ data: string[] }>('/products/units', { token });
    return res?.data ?? [];
  },

  async getNextCode(categoryId?: number, token?: string): Promise<string> {
    const qs = categoryId ? `?categoryId=${categoryId}` : '';
    const res = await apiClient.get<{ data: string }>(`/products/next-code${qs}`, { token });
    return res?.data;
  },

  // FIFO batches
  async getFifoBatches(id: string, token?: string): Promise<any[]> {
    const res = await apiClient.get<{ data: any[] }>(`/products/${id}/fifo-batches`, { token });
    return res?.data;
  },
};
