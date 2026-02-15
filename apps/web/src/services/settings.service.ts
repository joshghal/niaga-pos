import { apiClient } from '@/lib/api-client';

export interface AppSetting {
  key: string;
  value: string;
}

interface CompanyInfo {
  company_name?: string;
  company_address?: string;
}

export interface SettingsByCategory {
  [category: string]: AppSetting[];
}

export const settingsService = {
  async getSetting(key: string, token: string): Promise<AppSetting> {
    return apiClient.get<AppSetting>(`/settings/${key}`, { token });
  },

  async getCompanyInfo(token: string): Promise<CompanyInfo> {
    const res = await apiClient.get<{ message: string; data: Record<string, string> }>(
      '/settings/company',
      { token }
    );
    return {
      company_name: res.data?.company_name,
      company_address: res.data?.company_address,
    };
  },

  async getAllSettings(token: string): Promise<SettingsByCategory> {
    const res = await apiClient.get<{ message: string; data: SettingsByCategory }>(
      '/settings',
      { token }
    );
    return res?.data;
  },

  async updateSettings(settings: Array<{ key: string; value: string }>, token: string): Promise<void> {
    await apiClient.put('/settings', { settings }, { token });
  },
};
