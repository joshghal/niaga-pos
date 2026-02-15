import { apiClient } from '@/lib/api-client';

export interface Promotion {
  id: string;
  promoType: string;
  productId?: string;
  categoryId?: number;
  discountPct: number;
  fixedPrice: number;
  buyQty: number;
  getQty: number;
  pointValue: number;
  startDate: string;
  endDate: string;
  isActive: boolean;
  description?: string;
  product?: { id: string; code: string; name: string } | null;
  category?: { id: number; code: string; name: string } | null;
}

export const promotionsService = {
  async getPromotions(
    params?: { page?: number; limit?: number; search?: string; promoType?: string; activeOnly?: string },
    token?: string,
  ) {
    const qs = new URLSearchParams();
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    if (params?.search) qs.set('search', params.search);
    if (params?.promoType) qs.set('promoType', params.promoType);
    if (params?.activeOnly) qs.set('activeOnly', params.activeOnly);
    const res = await apiClient.get<{ data: Promotion[]; meta: any }>(`/promotions?${qs.toString()}`, { token });
    return res;
  },

  async createPromotion(data: Partial<Promotion>, token?: string) {
    const res = await apiClient.post<{ message: string; data: Promotion }>('/promotions', data, { token });
    return res?.data;
  },

  async updatePromotion(id: string, data: Partial<Promotion>, token?: string) {
    const res = await apiClient.put<{ message: string; data: Promotion }>(`/promotions/${id}`, data, { token });
    return res?.data;
  },

  async deletePromotion(id: string, token?: string) {
    await apiClient.delete(`/promotions/${id}`, undefined, { token });
  },

  async bulkUpdatePromotions(ids: string[], updates: Partial<Promotion>, token?: string) {
    const res = await apiClient.put<{ message: string; data: { count: number } }>(
      '/promotions/bulk',
      { ids, updates },
      { token },
    );
    return res?.data;
  },
};
