export enum PaymentType {
  TUNAI = 'tunai',
  KREDIT = 'kredit',
  CREDIT_CARD = 'credit_card',
  DEBIT_CARD = 'debit_card',
  TRANSFER = 'transfer',
}

export enum PurchaseType {
  TUNAI = 'tunai',
  KREDIT = 'kredit',
  KONVERSI = 'konversi',
}

export enum SettlementStatus {
  LUNAS = 'lunas',
  BELUM_LUNAS = 'belum_lunas',
}

export enum GiroStatus {
  BELUM_CAIR = 'belum_cair',
  CAIR = 'cair',
  TOLAK = 'tolak',
}

export enum CashDirection {
  MASUK = 'masuk',
  KELUAR = 'keluar',
}

export enum UserRole {
  SUPER_ADMIN = 'super_admin',
  ADMIN = 'admin',
  CASHIER = 'cashier',
  WAREHOUSE = 'warehouse',
  SALES_REP = 'sales_rep',
  VIEWER = 'viewer',
}
