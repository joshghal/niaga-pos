import { UserRole } from '@kompres/shared';

export const mockUser = {
  id: '550e8400-e29b-41d4-a716-446655440000',
  uid: 'admin',
  fullName: 'Administrator',
  role: UserRole.SUPER_ADMIN,
};

export const mockCashierUser = {
  id: '550e8400-e29b-41d4-a716-446655440001',
  uid: 'kasir1',
  fullName: 'Kasir Satu',
  role: UserRole.CASHIER,
};

export const mockWarehouseUser = {
  id: '550e8400-e29b-41d4-a716-446655440002',
  uid: 'gudang1',
  fullName: 'Gudang Satu',
  role: UserRole.WAREHOUSE,
};

export const mockTokens = {
  accessToken: 'mock-access-token-123',
  refreshToken: 'mock-refresh-token-456',
};

export const mockLoginResponse = {
  ...mockTokens,
  user: mockUser,
};

export const mockProduct = {
  id: '660e8400-e29b-41d4-a716-446655440000',
  code: 'BRG001',
  barcode: '8990001234567',
  name: 'Indomie Goreng',
  unit: 'DUS',
  costPrice: '85000',
  sellPrice1: '95000',
  sellPrice2: '93000',
  sellPrice3: '91000',
  stockActual: 100,
  taxRate: 11,
};

export const mockCustomer = {
  id: '770e8400-e29b-41d4-a716-446655440000',
  code: '0001',
  name: 'Toko Makmur',
  address: 'Jl. Merdeka 123',
  phone: '08123456789',
  defaultDiscount: 5,
  outstandingAr: '0',
  priceType: 1,
};

export const mockUmumCustomer = {
  id: '770e8400-e29b-41d4-a716-446655440099',
  code: '0000',
  name: 'UMUM',
  address: '',
  phone: '',
  defaultDiscount: 0,
  outstandingAr: '0',
  priceType: 1,
};

export const mockSupplier = {
  id: '880e8400-e29b-41d4-a716-446655440000',
  code: 'SUP001',
  name: 'PT Indofood',
  address: 'Jakarta',
  phone: '021-123456',
  outstandingAp: '0',
};

export const mockSalesman = {
  id: '990e8400-e29b-41d4-a716-446655440000',
  code: 'SLS001',
  name: 'Budi Salesman',
  commissionRate: '2.5',
};
