#!/usr/bin/env npx ts-node
// ============================================================================
// kOMPRES POS — Access .mdb → PostgreSQL Import Script
// Reads real data from POS GROSIR NEW - 2025/Data/Master.Mdb
// ============================================================================

import { PrismaClient, UserRole } from '@prisma/client';
import { execSync } from 'child_process';
import { randomUUID } from 'crypto';
import * as bcrypt from 'bcrypt';
import * as path from 'path';

const prisma = new PrismaClient();
const SALT_ROUNDS = 12;

const MDB_PATH = path.resolve(
  __dirname,
  '../../../../POS GROSIR NEW - 2025/Data/Master.Mdb',
);

// ============================================================================
// UNICODE → WINDOWS-1252 MAPPING (for encrypted settings decryption)
// Characters 0x80–0x9F are mapped to different Unicode code points
// ============================================================================
const UNICODE_TO_CP1252: Record<number, number> = {
  0x20ac: 0x80, 0x201a: 0x82, 0x0192: 0x83, 0x201e: 0x84,
  0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87, 0x02c6: 0x88,
  0x2030: 0x89, 0x0160: 0x8a, 0x2039: 0x8b, 0x0152: 0x8c,
  0x017d: 0x8e, 0x2018: 0x91, 0x2019: 0x92, 0x201c: 0x93,
  0x201d: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97,
  0x02dc: 0x98, 0x2122: 0x99, 0x0161: 0x9a, 0x203a: 0x9b,
  0x0153: 0x9c, 0x017e: 0x9e, 0x0178: 0x9f,
};

function unicodeToCp1252Byte(ch: string): number {
  const code = ch.charCodeAt(0);
  if (code < 256) return code;
  return UNICODE_TO_CP1252[code] ?? code;
}

// ============================================================================
// VB6 ENCRYPT.BAS — Decrypt function (key="sa")
// ============================================================================
function decryptVB6(encrypted: string, key: string = 'sa'): string {
  if (!encrypted) return '';

  // Calculate Math from key
  const keyCodes = key.split('').map((c) => c.charCodeAt(0));
  let math = keyCodes[0];

  for (let i = 1; i < keyCodes.length; i++) {
    const prev = keyCodes[i - 1];
    const curr = keyCodes[i];
    // Duplicate subtraction (intentional in VB6 source)
    if (math - curr >= 0 && curr <= prev) math -= curr;
    if (math - curr >= 0 && curr <= prev) math -= curr;
    if (curr >= math && curr >= prev) math += curr;
    if (curr < math && curr >= prev) math += curr;
  }

  // Step 1: Convert each encrypted char to 2-digit string using CP1252 byte values
  const chars = [...encrypted];
  let temp2 = '';
  for (let i = 0; i < chars.length; i++) {
    const byteVal = unicodeToCp1252Byte(chars[i]);
    const num = byteVal - 100;
    let s = String(num);
    if (i < chars.length - 1) {
      if (s.length === 1) s = '0' + s;
    }
    temp2 += s;
  }

  // Step 2: Split into 3-digit groups
  let newEncrypted = '';
  for (let i = 0; i < temp2.length; i += 3) {
    newEncrypted += temp2.substring(i, i + 3) + ' ';
  }

  // Step 3: Handle last group (if only 2 digits, add leading 0)
  const parts = newEncrypted.trim().split(' ').filter((p) => p.length > 0);
  if (parts.length > 0 && parts[parts.length - 1].length === 2) {
    const last = parts.pop()!;
    const prev = parts.pop() ?? '';
    const combined = prev + last;
    if (combined.length >= 3) {
      parts.push(combined.substring(0, 3));
      const remainder = combined.substring(3);
      if (remainder) parts.push('0' + remainder);
    }
  }

  // Step 4: Subtract Math from each group to get plaintext char
  let result = '';
  for (const part of parts) {
    const num = parseInt(part, 10);
    if (!isNaN(num)) {
      const charCode = num - math;
      if (charCode >= 0 && charCode <= 255) {
        result += String.fromCharCode(charCode);
      }
    }
  }

  return result;
}

// ============================================================================
// MDB EXPORT HELPER — Uses mdb-json for JSON Lines output
// ============================================================================
function exportTable(tableName: string): Record<string, any>[] {
  try {
    const output = execSync(
      `mdb-json "${MDB_PATH}" "${tableName}"`,
      { encoding: 'utf-8', maxBuffer: 200 * 1024 * 1024 },
    );
    return output
      .trim()
      .split('\n')
      .filter((line) => line.trim())
      .map((line) => JSON.parse(line));
  } catch (err) {
    console.error(`  ERROR exporting table "${tableName}":`, err);
    return [];
  }
}

// ============================================================================
// BATCH INSERT HELPER
// ============================================================================
async function batchCreateMany<T>(
  model: { createMany: (args: { data: T[]; skipDuplicates?: boolean }) => any },
  data: T[],
  batchSize = 500,
): Promise<number> {
  let total = 0;
  for (let i = 0; i < data.length; i += batchSize) {
    const batch = data.slice(i, i + batchSize);
    const result = await model.createMany({ data: batch, skipDuplicates: true });
    total += result.count;
  }
  return total;
}

// ============================================================================
// DATE PARSING HELPERS
// ============================================================================
function parseAccessDate(dateStr: string | null | undefined): Date | null {
  if (!dateStr) return null;
  // Access exports: "MM/DD/YY HH:MM:SS" or "MM/DD/YYYY"
  const match = dateStr.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (!match) return null;
  const [, month, day, yearStr] = match;
  let year = parseInt(yearStr, 10);
  if (year < 100) year += year < 50 ? 2000 : 1900;
  return new Date(year, parseInt(month, 10) - 1, parseInt(day, 10));
}

function parseAccessTime(dateStr: string | null | undefined): Date {
  // Extract time portion: "MM/DD/YY HH:MM:SS"
  if (!dateStr) return new Date('1970-01-01T00:00:00Z');
  const match = dateStr.match(/(\d{1,2}):(\d{2}):(\d{2})/);
  if (!match) return new Date('1970-01-01T00:00:00Z');
  const [, h, m, s] = match;
  return new Date(`1970-01-01T${h.padStart(2, '0')}:${m}:${s}Z`);
}

function toDecimal(val: any): number {
  if (val === null || val === undefined || val === '') return 0;
  const n = parseFloat(String(val));
  return isNaN(n) ? 0 : n;
}

function toInt(val: any): number {
  if (val === null || val === undefined || val === '') return 0;
  const n = parseInt(String(val), 10);
  return isNaN(n) ? 0 : n;
}

// ============================================================================
// LOOKUP MAPS — Code → UUID
// ============================================================================
const categoryMap = new Map<string, number>(); // Kelompok name → category.id
const productMap = new Map<string, string>();   // Kode_Barang → UUID
const customerMap = new Map<string, string>();  // Kode_Pelanggan → UUID
const supplierMap = new Map<string, string>();  // Kode_Supplier → UUID
const salesmanMap = new Map<string, string>();  // Kode → UUID

// ============================================================================
// IMPORT FUNCTIONS
// ============================================================================

async function clearDatabase() {
  console.log('[1/10] Clearing database...');

  // Delete in reverse FK order
  await prisma.saleDetail.deleteMany();
  await prisma.saleReturn.deleteMany();
  await prisma.receivablePayment.deleteMany();
  await prisma.receivableGiro.deleteMany();
  await prisma.invoiceCancellation.deleteMany();
  await prisma.saleAuditLog.deleteMany();
  await prisma.saleHeader.deleteMany();

  await prisma.purchaseReturn.deleteMany();
  await prisma.payablePayment.deleteMany();
  await prisma.payableGiro.deleteMany();
  await prisma.purchaseDetail.deleteMany();
  await prisma.purchaseHeader.deleteMany();

  await prisma.productAlias.deleteMany();
  await prisma.productPrice.deleteMany();
  await prisma.stockAdjustment.deleteMany();
  await prisma.transferDetail.deleteMany();
  await prisma.transferHeader.deleteMany();
  await prisma.distributionDetail.deleteMany();
  await prisma.distributionHeader.deleteMany();
  await prisma.stockOpnameRecord.deleteMany();
  await prisma.promotion.deleteMany();
  await prisma.product.deleteMany();
  await prisma.category.deleteMany();

  await prisma.pointRedemption.deleteMany();
  await prisma.pointBalance.deleteMany();
  await prisma.customerDeposit.deleteMany();
  await prisma.customer.deleteMany();

  await prisma.commissionPayment.deleteMany();
  await prisma.salesman.deleteMany();
  await prisma.supplier.deleteMany();

  await prisma.cashTransaction.deleteMany();
  await prisma.operationalExpense.deleteMany();
  await prisma.cashierDeposit.deleteMany();
  await prisma.shipment.deleteMany();
  await prisma.store.deleteMany();

  await prisma.setting.deleteMany();
  await prisma.printConfig.deleteMany();
  await prisma.transferType.deleteMany();

  await prisma.auditLog.deleteMany();
  await prisma.userPermissionOverride.deleteMany();
  await prisma.permission.deleteMany();
  await prisma.user.deleteMany();

  // Reset sequences
  const sequences = [
    'categories_id_seq', 'settings_id_seq', 'product_prices_id_seq',
    'product_aliases_id_seq', 'point_balances_id_seq', 'permissions_id_seq',
    'user_permission_overrides_id_seq', 'transfer_types_id_seq', 'print_configs_id_seq',
  ];
  for (const seq of sequences) {
    await prisma.$executeRawUnsafe(`ALTER SEQUENCE ${seq} RESTART WITH 1`);
  }

  console.log('  -> Database cleared\n');
}

async function importCategories() {
  console.log('[2/10] Importing categories (from Kelompok_Barang)...');
  const rows = exportTable('Kelompok_Barang');

  for (const row of rows) {
    const cat = await prisma.category.create({
      data: {
        code: row.Kode_Kelompok,
        name: row.Deskripsi,
      },
    });
    categoryMap.set(row.Deskripsi, cat.id);
  }

  // Advance sequence past created IDs
  const maxId = Math.max(...[...categoryMap.values()], 0);
  await prisma.$executeRawUnsafe(
    `ALTER SEQUENCE categories_id_seq RESTART WITH ${maxId + 1}`,
  );

  console.log(`  -> ${categoryMap.size} categories imported\n`);
}

async function importProducts() {
  console.log('[3/10] Importing products (from Barang)...');
  const rows = exportTable('Barang');

  const products: any[] = [];
  const prices: any[] = [];

  for (const row of rows) {
    const id = randomUUID();
    const code = row.Kode_Barang;
    productMap.set(code, id);

    const catId = categoryMap.get(row.Kelompok) ?? null;

    products.push({
      id,
      code,
      name: row.Nama_Barang || code,
      unit: row.Satuan || 'PCS',
      categoryId: catId,
      productGroup: row.Kelompok || null,
      purchasePrice: toDecimal(row.Harga_Beli),
      costPrice: toDecimal(row.Harga_Modal),
      margin: toDecimal(row.Margin),
      stockActual: toDecimal(row.Stock_Aktual),
      minSellQty: toDecimal(row.Min_Jual),
      minStock: toDecimal(row.Stock_Minimum),
      maxStock: toDecimal(row.Stok_Max),
      taxRate: toDecimal(row.Pajak),
      cubication: toDecimal(row.Kubikasi),
      commission: toDecimal(row.Nilai_Komisi),
      serviceFee: toDecimal(row.Jasa),
      isService: false,
      parentProductCode: row.Kode_Kemasan || null,
      packQuantity: toDecimal(row.Isi_Kemasan) || 1,
      isActive: toInt(row.Status) === 0, // 0 = active in VB6
    });

    // Price levels: Harga_Jual → level 1, Harga_Jual_1 → level 2, etc.
    const priceCols = [
      { field: 'Harga_Jual', level: 1 },
      { field: 'Harga_Jual_1', level: 2 },
      { field: 'Harga_Jual_2', level: 3 },
      { field: 'Harga_Jual_3', level: 4 },
      { field: 'Harga_Jual_4', level: 5 },
      { field: 'Harga_Jual_5', level: 6 },
    ];

    for (const { field, level } of priceCols) {
      const price = toDecimal(row[field]);
      if (price > 0) {
        prices.push({
          productId: id,
          priceLevel: level,
          sellPrice: price,
        });
      }
    }
  }

  const prodCount = await batchCreateMany(prisma.product as any, products);
  console.log(`  -> ${prodCount} products imported`);

  const priceCount = await batchCreateMany(prisma.productPrice as any, prices);
  console.log(`  -> ${priceCount} product prices imported\n`);
}

async function importAliases() {
  console.log('[4/10] Importing product aliases (from DataAlias)...');
  const rows = exportTable('DataAlias');

  const aliases: any[] = [];
  let skipped = 0;

  for (const row of rows) {
    const productId = productMap.get(row.Kode_Barang);
    if (!productId) {
      skipped++;
      continue;
    }
    aliases.push({
      productId,
      aliasCode: row.Kode_Alias,
    });
  }

  const count = await batchCreateMany(prisma.productAlias as any, aliases);
  console.log(`  -> ${count} aliases imported (${skipped} skipped - no matching product)\n`);
}

async function importCustomers() {
  console.log('[5/10] Importing customers (from Pelanggan)...');
  const rows = exportTable('Pelanggan');

  const customers: any[] = [];

  for (const row of rows) {
    const id = randomUUID();
    customerMap.set(row.Kode_Pelanggan, id);

    // Map Level_Harga to priceType:
    // "Harga Jual Umum" → 1 (main price), "Harga Jual 1" → 2, "Harga Jual 2" → 3
    let priceType = 1;
    const levelHarga = row.Level_Harga || '';
    const match = levelHarga.match(/Harga Jual (\d+)/);
    if (match) {
      priceType = parseInt(match[1], 10) + 1; // "Harga Jual 1" → 2
    }

    customers.push({
      id,
      code: row.Kode_Pelanggan,
      name: row.Nama_Pelanggan || row.Kode_Pelanggan,
      address: row.Alamat || null,
      phone: row.Telepon || null,
      category: row.Keterangan || null,
      priceType,
      totalPurchases: toDecimal(row.Nilai_Penjualan),
      outstandingAr: toDecimal(row.Nilai_Piutang),
      points: toDecimal(row.Poin),
      depositBalance: toDecimal(row.Deposit),
      creditLimit: toDecimal(row.Limit_Piutang),
      creditTermDays: toInt(row.Jangka),
      excludePoints: toInt(row.NonPoin) === 1,
      branch: row.Cabang ? String(row.Cabang) : null,
      joinDate: parseAccessDate(row.Join_Date) ?? new Date(),
      isActive: toInt(row.NonAktiv) === 0,
    });
  }

  const count = await batchCreateMany(prisma.customer as any, customers);
  console.log(`  -> ${count} customers imported\n`);
}

async function importSuppliers() {
  console.log('[6/10] Importing suppliers (from Supplier)...');
  const rows = exportTable('Supplier');

  const suppliers: any[] = [];

  for (const row of rows) {
    const id = randomUUID();
    supplierMap.set(row.Kode_Supplier, id);

    suppliers.push({
      id,
      code: row.Kode_Supplier,
      name: row.Nama_Supplier || row.Kode_Supplier,
      address: row.Alamat || null,
      phone: row.Telepon || null,
      contactPerson: row.Keterangan || null,
      creditTermDays: toInt(row.Jangka),
      totalPurchases: toDecimal(row.Nilai_Pembelian),
      outstandingAp: toDecimal(row.Nilai_Hutang),
      isActive: true,
    });
  }

  const count = await batchCreateMany(prisma.supplier as any, suppliers);
  console.log(`  -> ${count} suppliers imported\n`);
}

async function importSalesman() {
  console.log('[7/10] Importing salesman (from Sales)...');
  const rows = exportTable('Sales');

  for (const row of rows) {
    const id = randomUUID();
    salesmanMap.set(row.Kode, id);

    await prisma.salesman.create({
      data: {
        id,
        code: row.Kode,
        name: row.Nama_Sales || row.Kode,
        isActive: true,
      },
    });
  }

  console.log(`  -> ${salesmanMap.size} salesman imported\n`);
}

async function importUsers() {
  console.log('[8/10] Importing users (from Pemakaian)...');
  const rows = exportTable('Pemakaian');

  // Since MD5 hashes can't be converted to bcrypt, set known dev passwords
  const adminHash = await bcrypt.hash('Admin@123', SALT_ROUNDS);
  const cashierHash = await bcrypt.hash('Kasir@123', SALT_ROUNDS);

  let count = 0;
  for (const row of rows) {
    const isAdmin = toInt(row.level) === 1;
    const uid = row.UId;
    const name = row.Nama || uid;

    // Map roles: "A" = super_admin, other level=1 = admin, level=0 = cashier
    let role: UserRole = 'cashier';
    if (uid === 'A') {
      role = 'super_admin';
    } else if (isAdmin) {
      role = 'admin';
    }

    await prisma.user.create({
      data: {
        uid,
        fullName: name,
        passwordHash: isAdmin ? adminHash : cashierHash,
        role,
        isActive: true,
      },
    });
    count++;
  }

  console.log(`  -> ${count} users imported (passwords: Admin@123 / Kasir@123)\n`);
}

async function importSettings() {
  console.log('[9/10] Importing settings (from Setting)...');
  const rows = exportTable('Setting');
  if (rows.length === 0) {
    console.log('  -> No settings found\n');
    return;
  }

  const row = rows[0]; // Single row in Access

  // Decrypt company info
  const companyName = decryptVB6(row.Nama_Perusahaan || '', 'sa');
  const companyAddr = decryptVB6(row.Alamat || '', 'sa');
  const companyCity = decryptVB6(row.Kota || '', 'sa');
  const companyPhone = decryptVB6(row.Telepon || '', 'sa');

  // Map 80+ columns to key-value settings
  const settings: { key: string; value: string; category: string; valueType: string; description?: string }[] = [
    // Company info (decrypted)
    { key: 'company_name', value: companyName, category: 'company', valueType: 'string' },
    { key: 'company_address', value: companyAddr, category: 'company', valueType: 'string' },
    { key: 'company_city', value: companyCity, category: 'company', valueType: 'string' },
    { key: 'company_phone', value: companyPhone, category: 'company', valueType: 'string' },
    { key: 'company_npwp', value: (row.NPWP || '').trim(), category: 'company', valueType: 'string' },

    // Invoice/receipt
    { key: 'invoice_code', value: row.Kode_Faktur || 'NF', category: 'invoice', valueType: 'string' },
    { key: 'return_code', value: row.Kode_Retur || 'NR', category: 'invoice', valueType: 'string' },
    { key: 'invoice_type', value: row.Jenis_Faktur || '', category: 'invoice', valueType: 'string' },

    // Printer
    { key: 'printer_type', value: row.Jenis_Printer || '', category: 'printer', valueType: 'string' },
    { key: 'printer_brand', value: (row.Merk_Display || '').trim(), category: 'printer', valueType: 'string' },
    { key: 'printer_cutter', value: String(toInt(row.Cutter)), category: 'printer', valueType: 'boolean' },
    { key: 'font_size_1', value: String(toInt(row.Font1)), category: 'printer', valueType: 'number' },
    { key: 'font_size_2', value: String(toInt(row.Font2)), category: 'printer', valueType: 'number' },

    // Tax
    { key: 'ppn_enabled', value: String(toInt(row.xPPN) === 1), category: 'tax', valueType: 'boolean' },
    { key: 'ppn_rate', value: String(toDecimal(row.PPN)), category: 'tax', valueType: 'number' },
    { key: 'ppn_mode', value: String(toInt(row.ModPPN)), category: 'tax', valueType: 'number', description: '0=exclusive, 1=inclusive' },
    { key: 'exclude_ppn_from_profit', value: String(toInt(row.ExcPPN) === 1), category: 'tax', valueType: 'boolean' },

    // Discount
    { key: 'discount_enabled', value: String(toInt(row.xDisc) === 1), category: 'sales', valueType: 'boolean' },
    { key: 'default_discount', value: String(toDecimal(row.Discount)), category: 'sales', valueType: 'number' },
    { key: 'non_fix_price', value: String(toInt(row.NonFixPrice) === 1), category: 'sales', valueType: 'boolean', description: 'Allow price editing' },

    // Security
    { key: 'auto_lock_minutes', value: String(toInt(row.AutoLock)), category: 'security', valueType: 'number' },
    { key: 'price_lock', value: String(toInt(row.LockHrg) === 1), category: 'security', valueType: 'boolean' },
    { key: 'purchase_lock', value: String(toInt(row.LockBeli) === 1), category: 'security', valueType: 'boolean' },
    { key: 'lock_save', value: String(toInt(row.LockSave) === 1), category: 'security', valueType: 'boolean' },
    { key: 'lock_cashier', value: String(toInt(row.LockKasir) === 1), category: 'security', valueType: 'boolean' },

    // Backup
    { key: 'auto_backup_minutes', value: String(toInt(row.AutoBackup)), category: 'backup', valueType: 'number' },
    { key: 'backup_path', value: row.Path || '', category: 'backup', valueType: 'string' },

    // General
    { key: 'currency', value: row.Mata_Uang || 'Rupiah', category: 'general', valueType: 'string' },
    { key: 'barcode_enabled', value: String(toInt(row.Barcode) === 1), category: 'general', valueType: 'boolean' },
    { key: 'search_by_description', value: String(toInt(row.Cari_Deskripsi) === 1), category: 'general', valueType: 'boolean' },
    { key: 'product_group_enabled', value: String(toInt(row.Kelompok) === 1), category: 'general', valueType: 'boolean' },
    { key: 'max_product_name_length', value: String(toInt(row.MaxLenBrg) || 45), category: 'general', valueType: 'number' },
    { key: 'decimal_enabled', value: String(toInt(row.xDesimal) === 1), category: 'general', valueType: 'boolean' },
    { key: 'rounding_enabled', value: String(toInt(row.Pembulatan) === 1), category: 'general', valueType: 'boolean' },

    // Loyalty
    { key: 'loyalty_enabled', value: String(toInt(row.Poin) === 1), category: 'loyalty', valueType: 'boolean' },
    { key: 'loyalty_promo_mode', value: String(toInt(row.pPromo) === 1), category: 'loyalty', valueType: 'boolean' },
    { key: 'loyalty_promo_profit', value: String(toInt(row.PromoLaba) === 1), category: 'loyalty', valueType: 'boolean' },
    { key: 'loyalty_no_credit', value: String(toInt(row.NPKredit) === 1), category: 'loyalty', valueType: 'boolean', description: 'No points on credit sales' },

    // Sales
    { key: 'sales_commission_enabled', value: String(toInt(row.Sales) === 1), category: 'sales', valueType: 'boolean' },
    { key: 'credit_limit_enabled', value: String(toInt(row.LmtKredit) === 1), category: 'sales', valueType: 'boolean' },
    { key: 'profit_visibility', value: String(toInt(row.xLaba) === 1), category: 'sales', valueType: 'boolean', description: 'Show profit in reports' },
    { key: 'validation_enabled', value: String(toInt(row.xValidasi) === 1), category: 'sales', valueType: 'boolean' },
    { key: 'zero_transaction', value: String(toInt(row.TrxNol) === 1), category: 'sales', valueType: 'boolean', description: 'Allow zero-value transactions' },
    { key: 'bank_transfer_enabled', value: String(toInt(row.TrfBank) === 1), category: 'sales', valueType: 'boolean' },

    // Display
    { key: 'customer_display', value: String(toInt(row.Display) === 1), category: 'display', valueType: 'boolean' },
    { key: 'cash_drawer', value: String(toInt(row.Cash_Drawer) === 1), category: 'display', valueType: 'boolean' },

    // Scale
    { key: 'scale_enabled', value: String(toInt(row.Scala) > 0), category: 'hardware', valueType: 'boolean' },
    { key: 'scale_digits', value: String(toInt(row.Scala)), category: 'hardware', valueType: 'number' },
  ];

  const count = await batchCreateMany(prisma.setting as any, settings);
  console.log(`  -> ${count} settings imported (company: "${companyName}")\n`);
}

async function importRecentPurchases() {
  console.log('[10/10] Importing recent purchases (last 500 from Pembelian_Umum + Detil)...');

  const allHeaders = exportTable('Pembelian_Umum');
  // Take last 500 purchase headers (most recent)
  const headers = allHeaders.slice(-500);

  const invoiceSet = new Set(headers.map((h) => h.No_Faktur_Beli));

  // Pregenerate purchase header UUIDs
  const purchaseHeaderMap = new Map<string, string>(); // invoice → UUID

  const headerData: any[] = [];
  for (const row of headers) {
    const id = randomUUID();
    const invoiceNumber = row.No_Faktur_Beli;
    purchaseHeaderMap.set(invoiceNumber, id);

    const supplierId = supplierMap.get(row.Kode_Supplier);
    if (!supplierId) continue;

    // Map purchase type
    let purchaseType: 'tunai' | 'kredit' | 'konversi' = 'tunai';
    const typeStr = (row.Type || '').toLowerCase();
    if (typeStr === 'konversi') purchaseType = 'konversi';
    else if (typeStr === 'kredit') purchaseType = 'kredit';

    // Map settlement
    const settlement: 'lunas' | 'belum_lunas' =
      (row.Pelunasan || '').toLowerCase().includes('belum') ? 'belum_lunas' : 'lunas';

    headerData.push({
      id,
      invoiceNumber,
      purchaseDate: parseAccessDate(row.Tgl_Beli) ?? new Date(),
      supplierId,
      purchaseType,
      subtotal: toDecimal(row.Nilai_Pembelian),
      total: toDecimal(row.Total_Pembelian),
      downPayment: toDecimal(row.DP),
      taxRate: toDecimal(row.PPN),
      operator: row.Operator || 'SYSTEM',
      settlement,
      isValidated: toInt(row.Validasi) === 1,
      isExtendedValid: toInt(row.xValid) === 1,
      taxInvoiceNo: row.NoFP || null,
      dueDate: parseAccessDate(row.Tgl_Jatuh_Tempo),
    });
  }

  const hdrCount = await batchCreateMany(prisma.purchaseHeader as any, headerData);
  console.log(`  -> ${hdrCount} purchase headers imported`);

  // Import matching purchase details
  const allDetails = exportTable('Pembelian_Detil');
  const detailData: any[] = [];

  for (const row of allDetails) {
    const headerId = purchaseHeaderMap.get(row.No_Faktur_Beli);
    if (!headerId) continue; // Not in our selected headers

    const productId = productMap.get(row.Kode_Barang);
    if (!productId) continue;

    detailData.push({
      id: randomUUID(),
      purchaseHeaderId: headerId,
      productId,
      purchasePrice: toDecimal(row.Harga_Beli),
      quantity: toDecimal(row.Jumlah_Beli),
      remaining: toDecimal(row.Sisa),
      discount1: toDecimal(row.Diskon),
      discount2: toDecimal(row.Disc2),
      discount3: toDecimal(row.Disc3),
      discount4: toDecimal(row.Disc4),
      taxPct: toDecimal(row.PPN),
      originTaxPct: toDecimal(row.PPN_Asal),
      purchaseDate: parseAccessDate(row.Tgl_Beli) ?? new Date(),
      purchaseTime: parseAccessTime(row.Jam),
      origin: row.Asal || null,
      isValidated: toInt(row.Validasi) === 1,
      returnQuantity: toDecimal(row.Jumlah_retur),
    });
  }

  const detCount = await batchCreateMany(prisma.purchaseDetail as any, detailData);
  console.log(`  -> ${detCount} purchase details imported (FIFO batches)\n`);
}

// ============================================================================
// MAIN
// ============================================================================
async function main() {
  console.log('='.repeat(60));
  console.log('  kOMPRES POS — Access .mdb → PostgreSQL Import');
  console.log(`  Source: ${MDB_PATH}`);
  console.log('='.repeat(60) + '\n');

  // Verify mdbtools is installed
  try {
    execSync('which mdb-json', { encoding: 'utf-8' });
  } catch {
    console.error('ERROR: mdb-json not found. Install mdbtools: brew install mdbtools');
    process.exit(1);
  }

  // Verify .mdb file exists
  try {
    execSync(`test -f "${MDB_PATH}"`, { encoding: 'utf-8' });
  } catch {
    console.error(`ERROR: .mdb file not found at ${MDB_PATH}`);
    process.exit(1);
  }

  const start = Date.now();

  await clearDatabase();
  await importCategories();
  await importProducts();
  await importAliases();
  await importCustomers();
  await importSuppliers();
  await importSalesman();
  await importUsers();
  await importSettings();
  await importRecentPurchases();

  const elapsed = ((Date.now() - start) / 1000).toFixed(1);

  console.log('='.repeat(60));
  console.log('  IMPORT COMPLETE');
  console.log('='.repeat(60));
  console.log(`  Categories:       ${categoryMap.size}`);
  console.log(`  Products:         ${productMap.size}`);
  console.log(`  Customers:        ${customerMap.size}`);
  console.log(`  Suppliers:        ${supplierMap.size}`);
  console.log(`  Salesman:         ${salesmanMap.size}`);
  console.log(`  Time:             ${elapsed}s`);
  console.log('='.repeat(60) + '\n');
}

main()
  .catch((e) => {
    console.error('Import failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
