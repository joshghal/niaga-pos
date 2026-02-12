// ============================================================================
// kOMPRES POS — Database Seed Script
// Populates realistic Indonesian POS test data
// ============================================================================

import { PrismaClient } from '../src/generated/prisma';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

export async function seed() {
  console.log('--- kOMPRES POS: Seeding database ---\n');

  await prisma.$transaction(async (tx) => {
    // ========================================================================
    // CLEANUP — delete in reverse FK order
    // ========================================================================
    console.log('[1/11] Cleaning existing data...');

    await tx.saleDetail.deleteMany();
    await tx.saleReturn.deleteMany();
    await tx.receivablePayment.deleteMany();
    await tx.receivableGiro.deleteMany();
    await tx.invoiceCancellation.deleteMany();
    await tx.saleAuditLog.deleteMany();
    await tx.saleHeader.deleteMany();

    await tx.purchaseReturn.deleteMany();
    await tx.payablePayment.deleteMany();
    await tx.payableGiro.deleteMany();
    await tx.purchaseDetail.deleteMany();
    await tx.purchaseHeader.deleteMany();

    await tx.productAlias.deleteMany();
    await tx.productPrice.deleteMany();
    await tx.stockAdjustment.deleteMany();
    await tx.transferDetail.deleteMany();
    await tx.transferHeader.deleteMany();
    await tx.distributionDetail.deleteMany();
    await tx.distributionHeader.deleteMany();
    await tx.stockOpnameRecord.deleteMany();
    await tx.promotion.deleteMany();
    await tx.purchaseOrderDetail.deleteMany();
    await tx.purchaseOrder.deleteMany();
    await tx.product.deleteMany();
    await tx.category.deleteMany();

    await tx.pointRedemption.deleteMany();
    await tx.pointBalance.deleteMany();
    await tx.customerDeposit.deleteMany();
    await tx.customer.deleteMany();

    await tx.commissionPayment.deleteMany();
    await tx.salesman.deleteMany();
    await tx.supplier.deleteMany();

    await tx.cashTransaction.deleteMany();
    await tx.operationalExpense.deleteMany();
    await tx.cashierDeposit.deleteMany();
    await tx.shipment.deleteMany();
    await tx.store.deleteMany();

    await tx.setting.deleteMany();
    await tx.printConfig.deleteMany();
    await tx.transferType.deleteMany();

    await tx.auditLog.deleteMany();
    await tx.userPermissionOverride.deleteMany();
    await tx.permission.deleteMany();
    await tx.user.deleteMany();

    // Reset auto-increment sequences
    await tx.$executeRawUnsafe(
      "ALTER SEQUENCE categories_id_seq RESTART WITH 1",
    );
    await tx.$executeRawUnsafe(
      "ALTER SEQUENCE settings_id_seq RESTART WITH 1",
    );
    await tx.$executeRawUnsafe(
      "ALTER SEQUENCE product_prices_id_seq RESTART WITH 1",
    );
    await tx.$executeRawUnsafe(
      "ALTER SEQUENCE product_aliases_id_seq RESTART WITH 1",
    );
    await tx.$executeRawUnsafe(
      "ALTER SEQUENCE point_balances_id_seq RESTART WITH 1",
    );
    await tx.$executeRawUnsafe(
      "ALTER SEQUENCE permissions_id_seq RESTART WITH 1",
    );
    await tx.$executeRawUnsafe(
      "ALTER SEQUENCE user_permission_overrides_id_seq RESTART WITH 1",
    );
    await tx.$executeRawUnsafe(
      "ALTER SEQUENCE transfer_types_id_seq RESTART WITH 1",
    );
    await tx.$executeRawUnsafe(
      "ALTER SEQUENCE print_configs_id_seq RESTART WITH 1",
    );

    // ========================================================================
    // 1. USERS
    // ========================================================================
    console.log('[2/11] Creating users...');

    const SALT_ROUNDS = 12;

    const adminUser = await tx.user.create({
      data: {
        uid: 'admin',
        fullName: 'Administrator',
        passwordHash: await bcrypt.hash('admin123', SALT_ROUNDS),
        role: 'super_admin',
        isActive: true,
      },
    });

    const kasir1User = await tx.user.create({
      data: {
        uid: 'kasir1',
        fullName: 'Kasir Satu',
        passwordHash: await bcrypt.hash('kasir123', SALT_ROUNDS),
        role: 'cashier',
        isActive: true,
      },
    });

    const gudang1User = await tx.user.create({
      data: {
        uid: 'gudang1',
        fullName: 'Staff Gudang',
        passwordHash: await bcrypt.hash('gudang123', SALT_ROUNDS),
        role: 'warehouse',
        isActive: true,
      },
    });

    console.log(
      `  -> 3 users created: ${adminUser.uid}, ${kasir1User.uid}, ${gudang1User.uid}`,
    );

    // ========================================================================
    // 2. CATEGORIES
    // ========================================================================
    console.log('[3/11] Creating categories...');

    const catMakanan = await tx.category.create({
      data: { id: 1, code: 'MKN', name: 'Makanan' },
    });

    const catMinuman = await tx.category.create({
      data: { id: 2, code: 'MNM', name: 'Minuman' },
    });

    const catMieInstan = await tx.category.create({
      data: { id: 3, code: 'MIE', name: 'Mie Instan', parentId: catMakanan.id },
    });

    const catATK = await tx.category.create({
      data: {
        id: 4,
        code: 'ATK',
        name: 'Alat Tulis',
        description: 'Peralatan tulis kantor',
      },
    });

    // Advance the sequence past our manually-set IDs
    await tx.$executeRawUnsafe(
      "ALTER SEQUENCE categories_id_seq RESTART WITH 5",
    );

    console.log(
      `  -> 4 categories created: ${catMakanan.name}, ${catMinuman.name}, ${catMieInstan.name} (child), ${catATK.name}`,
    );

    // ========================================================================
    // 3. PRODUCTS
    // ========================================================================
    console.log('[4/11] Creating products...');

    const prodIndomieGoreng = await tx.product.create({
      data: {
        code: 'BRG001',
        name: 'Indomie Goreng',
        barcode: '8991234567890',
        unit: 'PCS',
        categoryId: catMieInstan.id,
        purchasePrice: 2500,
        costPrice: 2650,
        stockActual: 150,
        taxRate: 11,
      },
    });

    const prodIndomieSoto = await tx.product.create({
      data: {
        code: 'BRG002',
        name: 'Indomie Kuah Soto',
        barcode: '8991234567891',
        unit: 'PCS',
        categoryId: catMieInstan.id,
        purchasePrice: 2500,
        costPrice: 2600,
        stockActual: 80,
      },
    });

    const prodAqua = await tx.product.create({
      data: {
        code: 'BRG003',
        name: 'Aqua 600ml',
        barcode: '8991234567892',
        unit: 'BTL',
        categoryId: catMinuman.id,
        purchasePrice: 3000,
        costPrice: 3200,
        stockActual: 200,
      },
    });

    const prodPulpen = await tx.product.create({
      data: {
        code: 'BRG004',
        name: 'Pulpen Pilot',
        barcode: '8991234567893',
        unit: 'PCS',
        categoryId: catATK.id,
        purchasePrice: 5000,
        costPrice: 5500,
        stockActual: 50,
      },
    });

    const prodNonaktif = await tx.product.create({
      data: {
        code: 'BRG005',
        name: 'Produk Nonaktif',
        unit: 'PCS',
        isActive: false,
        stockActual: 0,
      },
    });

    console.log(
      `  -> 5 products created: ${prodIndomieGoreng.name}, ${prodIndomieSoto.name}, ${prodAqua.name}, ${prodPulpen.name}, ${prodNonaktif.name}`,
    );

    // ========================================================================
    // 4. PRODUCT PRICES
    // ========================================================================
    console.log('[5/11] Creating product prices...');

    const indomieGorengPrices = await Promise.all([
      tx.productPrice.create({
        data: {
          productId: prodIndomieGoreng.id,
          priceLevel: 1,
          sellPrice: 3500,
        },
      }),
      tx.productPrice.create({
        data: {
          productId: prodIndomieGoreng.id,
          priceLevel: 2,
          sellPrice: 3300,
        },
      }),
      tx.productPrice.create({
        data: {
          productId: prodIndomieGoreng.id,
          priceLevel: 3,
          sellPrice: 3100,
        },
      }),
    ]);

    const aquaPrices = await Promise.all([
      tx.productPrice.create({
        data: {
          productId: prodAqua.id,
          priceLevel: 1,
          sellPrice: 4000,
        },
      }),
      tx.productPrice.create({
        data: {
          productId: prodAqua.id,
          priceLevel: 2,
          sellPrice: 3800,
        },
      }),
    ]);

    console.log(
      `  -> 5 product prices created (Indomie Goreng: 3 levels, Aqua: 2 levels)`,
    );

    // ========================================================================
    // 5. PRODUCT ALIASES
    // ========================================================================
    console.log('[6/11] Creating product aliases...');

    const aliases = await Promise.all([
      tx.productAlias.create({
        data: {
          productId: prodIndomieGoreng.id,
          aliasCode: 'INDOMIE-GR',
        },
      }),
      tx.productAlias.create({
        data: {
          productId: prodIndomieGoreng.id,
          aliasCode: 'MIEGORENG01',
        },
      }),
    ]);

    console.log(
      `  -> 2 product aliases created for ${prodIndomieGoreng.name}`,
    );

    // ========================================================================
    // 6. CUSTOMERS
    // ========================================================================
    console.log('[7/11] Creating customers...');

    const custUmum = await tx.customer.create({
      data: {
        code: '0000',
        name: 'UMUM',
        priceType: 1,
      },
    });

    const custJayaAbadi = await tx.customer.create({
      data: {
        code: 'C001',
        name: 'Toko Jaya Abadi',
        address: 'Jl. Raya No. 10, Jakarta',
        phone: '021-5551234',
        priceType: 1,
        outstandingAr: 500000,
        creditLimit: 2000000,
        creditTermDays: 30,
      },
    });

    const custMakmurSentosa = await tx.customer.create({
      data: {
        code: 'C002',
        name: 'Toko Makmur Sentosa',
        address: 'Jl. Merdeka No. 25, Bandung',
        phone: '022-5555678',
        priceType: 2,
        outstandingAr: 0,
        creditLimit: 5000000,
      },
    });

    console.log(
      `  -> 3 customers created: ${custUmum.name}, ${custJayaAbadi.name}, ${custMakmurSentosa.name}`,
    );

    // ========================================================================
    // 7. SUPPLIERS
    // ========================================================================
    console.log('[8/11] Creating suppliers...');

    const supIndofood = await tx.supplier.create({
      data: {
        code: 'S001',
        name: 'PT Indofood Sukses Makmur',
        address: 'Jakarta',
        phone: '021-1234567',
        contactPerson: 'Budi',
        outstandingAp: 1000000,
      },
    });

    const supDanone = await tx.supplier.create({
      data: {
        code: 'S002',
        name: 'PT Danone Aqua',
        address: 'Bekasi',
        phone: '021-7654321',
        contactPerson: 'Sari',
        outstandingAp: 0,
      },
    });

    console.log(
      `  -> 2 suppliers created: ${supIndofood.name}, ${supDanone.name}`,
    );

    // ========================================================================
    // 8. SALESMAN
    // ========================================================================
    console.log('[9/11] Creating salesman...');

    const salesBudi = await tx.salesman.create({
      data: {
        code: 'SL001',
        name: 'Budi Santoso',
        isActive: true,
      },
    });

    const salesAndi = await tx.salesman.create({
      data: {
        code: 'SL002',
        name: 'Andi Wijaya',
        isActive: false,
      },
    });

    console.log(
      `  -> 2 salesman created: ${salesBudi.name}, ${salesAndi.name} (inactive)`,
    );

    // ========================================================================
    // 9. SETTINGS
    // ========================================================================
    console.log('[10/11] Creating settings...');

    const settings = await Promise.all([
      tx.setting.create({
        data: {
          key: 'company_name',
          value: 'Toko Test kOMPRES',
          category: 'company',
          valueType: 'string',
        },
      }),
      tx.setting.create({
        data: {
          key: 'company_address',
          value: 'Jl. Contoh No. 123',
          category: 'company',
          valueType: 'string',
        },
      }),
      tx.setting.create({
        data: {
          key: 'company_city',
          value: 'Jakarta',
          category: 'company',
          valueType: 'string',
        },
      }),
      tx.setting.create({
        data: {
          key: 'company_phone',
          value: '021-9876543',
          category: 'company',
          valueType: 'string',
        },
      }),
      tx.setting.create({
        data: {
          key: 'company_npwp',
          value: '12.345.678.9-012.345',
          category: 'company',
          valueType: 'string',
        },
      }),
      tx.setting.create({
        data: {
          key: 'ppn_enabled',
          value: 'false',
          category: 'tax',
          valueType: 'boolean',
        },
      }),
      tx.setting.create({
        data: {
          key: 'ppn_rate',
          value: '11',
          category: 'tax',
          valueType: 'number',
        },
      }),
      tx.setting.create({
        data: {
          key: 'loyalty_enabled',
          value: 'true',
          category: 'loyalty',
          valueType: 'boolean',
        },
      }),
      tx.setting.create({
        data: {
          key: 'point_value',
          value: '10000',
          category: 'loyalty',
          valueType: 'number',
          description: 'Setiap kelipatan berapa rupiah mendapat 1 poin',
        },
      }),
      tx.setting.create({
        data: {
          key: 'printer_type',
          value: 'thermal80',
          category: 'printer',
          valueType: 'string',
        },
      }),
      // Phase 4.5 — new settings
      tx.setting.create({
        data: {
          key: 'no_points_on_kredit',
          value: 'false',
          category: 'loyalty',
          valueType: 'boolean',
          description: 'Jika true, penjualan kredit tidak mendapat poin',
        },
      }),
      tx.setting.create({
        data: {
          key: 'include_tax_in_cost',
          value: 'true',
          category: 'sales',
          valueType: 'boolean',
          description: 'Sertakan pajak pembelian dalam harga pokok FIFO',
        },
      }),
      tx.setting.create({
        data: {
          key: 'prefix_sale_invoice',
          value: 'FJ',
          category: 'invoicing',
          valueType: 'string',
        },
      }),
      tx.setting.create({
        data: {
          key: 'group_pricing_enabled',
          value: 'false',
          category: 'sales',
          valueType: 'boolean',
          description: 'Aktifkan harga grup (VB6: bGrpPrice)',
        },
      }),
      tx.setting.create({
        data: {
          key: 'prefix_purchase_invoice',
          value: 'PB',
          category: 'invoicing',
          valueType: 'string',
        },
      }),
      tx.setting.create({
        data: {
          key: 'prefix_sale_return',
          value: 'RJ',
          category: 'invoicing',
          valueType: 'string',
        },
      }),
      tx.setting.create({
        data: {
          key: 'prefix_purchase_return',
          value: 'RB',
          category: 'invoicing',
          valueType: 'string',
        },
      }),
      tx.setting.create({
        data: {
          key: 'prefix_cash_in',
          value: 'KM',
          category: 'invoicing',
          valueType: 'string',
        },
      }),
      tx.setting.create({
        data: {
          key: 'prefix_cash_out',
          value: 'KK',
          category: 'invoicing',
          valueType: 'string',
        },
      }),
      tx.setting.create({
        data: {
          key: 'prefix_ar_receipt',
          value: 'KP',
          category: 'invoicing',
          valueType: 'string',
        },
      }),
      tx.setting.create({
        data: {
          key: 'prefix_ap_receipt',
          value: 'KH',
          category: 'invoicing',
          valueType: 'string',
        },
      }),
      // Fix 27: VB6 feature flags from MdlPublic.bas
      tx.setting.upsert({
        where: { key: 'lock_sell_below_cost' },
        update: {},
        create: {
          key: 'lock_sell_below_cost',
          value: 'false',
          category: 'sales',
          valueType: 'boolean',
          description: 'VB6 bLockHrg — Larang jual di bawah harga pokok',
        },
      }),
      tx.setting.upsert({
        where: { key: 'enable_special_price' },
        update: {},
        create: {
          key: 'enable_special_price',
          value: 'false',
          category: 'sales',
          valueType: 'boolean',
          description: 'VB6 bSpcPrice — Aktifkan harga khusus',
        },
      }),
      tx.setting.upsert({
        where: { key: 'enable_retail_mode' },
        update: {},
        create: {
          key: 'enable_retail_mode',
          value: 'false',
          category: 'general',
          valueType: 'boolean',
          description: 'VB6 bRetail — Mode retail (bukan grosir)',
        },
      }),
      tx.setting.upsert({
        where: { key: 'enable_decimal_qty' },
        update: {},
        create: {
          key: 'enable_decimal_qty',
          value: 'true',
          category: 'sales',
          valueType: 'boolean',
          description: 'VB6 bDesimal — Izinkan qty desimal',
        },
      }),
      tx.setting.upsert({
        where: { key: 'lock_supplier_customer' },
        update: {},
        create: {
          key: 'lock_supplier_customer',
          value: 'false',
          category: 'general',
          valueType: 'boolean',
          description: 'VB6 bLockSupCust — Kunci data supplier/customer',
        },
      }),
      tx.setting.upsert({
        where: { key: 'enable_barcode_scan' },
        update: {},
        create: {
          key: 'enable_barcode_scan',
          value: 'false',
          category: 'general',
          valueType: 'boolean',
          description: 'VB6 bKmsBrg — Aktifkan pemindai barcode',
        },
      }),
      tx.setting.upsert({
        where: { key: 'auto_print_invoice' },
        update: {},
        create: {
          key: 'auto_print_invoice',
          value: 'false',
          category: 'printer',
          valueType: 'boolean',
          description: 'VB6 bAutoPrint — Cetak faktur otomatis setelah simpan',
        },
      }),
      tx.setting.upsert({
        where: { key: 'show_stock_warning' },
        update: {},
        create: {
          key: 'show_stock_warning',
          value: 'true',
          category: 'inventory',
          valueType: 'boolean',
          description: 'VB6 bStokAlert — Tampilkan peringatan stok habis',
        },
      }),
      // Phase 4.12: Missing business-critical settings from MdlPublic.bas + Config.txt
      tx.setting.upsert({
        where: { key: 'allow_date_change' },
        update: {},
        create: {
          key: 'allow_date_change',
          value: 'false',
          category: 'sales',
          valueType: 'boolean',
          description: 'VB6 bUbahTglJual — Kasir boleh ubah tanggal jual',
        },
      }),
      tx.setting.upsert({
        where: { key: 'require_customer' },
        update: {},
        create: {
          key: 'require_customer',
          value: 'false',
          category: 'sales',
          valueType: 'boolean',
          description: 'VB6 bCustKosong — Pelanggan wajib dipilih saat jual',
        },
      }),
      tx.setting.upsert({
        where: { key: 'enable_4tier_discount' },
        update: {},
        create: {
          key: 'enable_4tier_discount',
          value: 'true',
          category: 'purchases',
          valueType: 'boolean',
          description: 'VB6 bDisc — Tampilkan diskon 4 tingkat di pembelian',
        },
      }),
      tx.setting.upsert({
        where: { key: 'enable_credit_limit' },
        update: {},
        create: {
          key: 'enable_credit_limit',
          value: 'true',
          category: 'sales',
          valueType: 'boolean',
          description: 'VB6 bLimitPiutang — Aktifkan batas piutang pelanggan',
        },
      }),
      tx.setting.upsert({
        where: { key: 'enable_conversion' },
        update: {},
        create: {
          key: 'enable_conversion',
          value: 'true',
          category: 'inventory',
          valueType: 'boolean',
          description: 'VB6 bKonversi — Izinkan konversi kemasan',
        },
      }),
      tx.setting.upsert({
        where: { key: 'show_cost_in_reports' },
        update: {},
        create: {
          key: 'show_cost_in_reports',
          value: 'true',
          category: 'reports',
          valueType: 'boolean',
          description: 'VB6 bShowModal — Tampilkan harga pokok/laba ke admin',
        },
      }),
      tx.setting.upsert({
        where: { key: 'enable_commission' },
        update: {},
        create: {
          key: 'enable_commission',
          value: 'true',
          category: 'sales',
          valueType: 'boolean',
          description: 'VB6 bKomisi — Aktifkan komisi salesman',
        },
      }),
      tx.setting.upsert({
        where: { key: 'enable_giro' },
        update: {},
        create: {
          key: 'enable_giro',
          value: 'true',
          category: 'payments',
          valueType: 'boolean',
          description: 'VB6 bGiro — Aktifkan pembayaran giro/cek',
        },
      }),
      tx.setting.upsert({
        where: { key: 'auto_backup_enabled' },
        update: {},
        create: {
          key: 'auto_backup_enabled',
          value: 'false',
          category: 'general',
          valueType: 'boolean',
          description: 'VB6 AutoBackup — Backup otomatis saat tutup',
        },
      }),
      tx.setting.upsert({
        where: { key: 'backup_path' },
        update: {},
        create: {
          key: 'backup_path',
          value: '',
          category: 'general',
          valueType: 'string',
          description: 'VB6 Path — Direktori backup database',
        },
      }),
      tx.setting.upsert({
        where: { key: 'printer_port' },
        update: {},
        create: {
          key: 'printer_port',
          value: 'USB001',
          category: 'printer',
          valueType: 'string',
          description: 'Config.txt baris 2 — Port printer',
        },
      }),
      tx.setting.upsert({
        where: { key: 'display_type' },
        update: {},
        create: {
          key: 'display_type',
          value: 'none',
          category: 'printer',
          valueType: 'string',
          description: 'Config.txt baris 4 — Tipe display pelanggan',
        },
      }),
      tx.setting.upsert({
        where: { key: 'invoice_type' },
        update: {},
        create: {
          key: 'invoice_type',
          value: 'thermal',
          category: 'printer',
          valueType: 'string',
          description: 'Config.txt baris 5-6 — Format faktur (thermal/dot_matrix/a4)',
        },
      }),
      tx.setting.upsert({
        where: { key: 'thermal_width' },
        update: {},
        create: {
          key: 'thermal_width',
          value: '80',
          category: 'printer',
          valueType: 'number',
          description: 'Thermal.txt — Lebar kertas thermal (58 atau 80 mm)',
        },
      }),
      tx.setting.upsert({
        where: { key: 'currency_symbol' },
        update: {},
        create: {
          key: 'currency_symbol',
          value: 'Rp',
          category: 'general',
          valueType: 'string',
          description: 'VB6 Mata_Uang — Simbol mata uang',
        },
      }),
      tx.setting.upsert({
        where: { key: 'enable_promo' },
        update: {},
        create: {
          key: 'enable_promo',
          value: 'false',
          category: 'sales',
          valueType: 'boolean',
          description: 'VB6 bPromo — Aktifkan harga promo',
        },
      }),
      tx.setting.upsert({
        where: { key: 'enable_deposit' },
        update: {},
        create: {
          key: 'enable_deposit',
          value: 'true',
          category: 'payments',
          valueType: 'boolean',
          description: 'VB6 bDeposit — Aktifkan fitur deposit pelanggan',
        },
      }),
      tx.setting.upsert({
        where: { key: 'default_payment_type' },
        update: {},
        create: {
          key: 'default_payment_type',
          value: 'tunai',
          category: 'sales',
          valueType: 'string',
          description: 'Default metode pembayaran saat buat penjualan baru',
        },
      }),
      // Phase 9 Batch D: Additional VB6 settings from Frmlogin.frm L246-500
      tx.setting.upsert({
        where: { key: 'lock_harga_jual' },
        update: {},
        create: {
          key: 'lock_harga_jual',
          value: 'false',
          category: 'sales',
          valueType: 'boolean',
          description: 'VB6 bLockHrg — Larang edit harga jual saat penjualan',
        },
      }),
      tx.setting.upsert({
        where: { key: 'minimum_margin' },
        update: {},
        create: {
          key: 'minimum_margin',
          value: '5',
          category: 'purchases',
          valueType: 'number',
          description: 'VB6 — Margin minimum (%) untuk warning',
        },
      }),
      tx.setting.upsert({
        where: { key: 'limit_kredit_enabled' },
        update: {},
        create: {
          key: 'limit_kredit_enabled',
          value: 'true',
          category: 'sales',
          valueType: 'boolean',
          description: 'VB6 bLimitKredit — Aktifkan batas kredit pelanggan',
        },
      }),
      tx.setting.upsert({
        where: { key: 'auto_purchase_number' },
        update: {},
        create: {
          key: 'auto_purchase_number',
          value: 'true',
          category: 'purchases',
          valueType: 'boolean',
          description: 'VB6 bAutoBeli — Auto-generate nomor faktur beli',
        },
      }),
      tx.setting.upsert({
        where: { key: 'modal_visible' },
        update: {},
        create: {
          key: 'modal_visible',
          value: 'false',
          category: 'reports',
          valueType: 'boolean',
          description: 'VB6 bModalVisible — Tampilkan modal di POS',
        },
      }),
      tx.setting.upsert({
        where: { key: 'komisi_enabled' },
        update: {},
        create: {
          key: 'komisi_enabled',
          value: 'true',
          category: 'sales',
          valueType: 'boolean',
          description: 'VB6 bKomisi — Aktifkan perhitungan komisi',
        },
      }),
      tx.setting.upsert({
        where: { key: 'max_backdate_days' },
        update: {},
        create: {
          key: 'max_backdate_days',
          value: '3650',
          category: 'general',
          valueType: 'number',
          description: 'Maksimal hari mundur tanggal transaksi',
        },
      }),
      tx.setting.upsert({
        where: { key: 'idle_timeout_minutes' },
        update: {},
        create: {
          key: 'idle_timeout_minutes',
          value: '15',
          category: 'general',
          valueType: 'number',
          description: 'VB6 — Timeout idle session (menit)',
        },
      }),
      tx.setting.upsert({
        where: { key: 'enable_giro_payment' },
        update: {},
        create: {
          key: 'enable_giro_payment',
          value: 'true',
          category: 'payments',
          valueType: 'boolean',
          description: 'VB6 — Aktifkan pembayaran via giro',
        },
      }),
      tx.setting.upsert({
        where: { key: 'enable_transfer_payment' },
        update: {},
        create: {
          key: 'enable_transfer_payment',
          value: 'true',
          category: 'payments',
          valueType: 'boolean',
          description: 'VB6 — Aktifkan pembayaran transfer bank',
        },
      }),
      tx.setting.upsert({
        where: { key: 'enable_card_payment' },
        update: {},
        create: {
          key: 'enable_card_payment',
          value: 'true',
          category: 'payments',
          valueType: 'boolean',
          description: 'VB6 — Aktifkan pembayaran kartu kredit/debit',
        },
      }),
      tx.setting.upsert({
        where: { key: 'print_copies' },
        update: {},
        create: {
          key: 'print_copies',
          value: '1',
          category: 'printer',
          valueType: 'number',
          description: 'VB6 — Jumlah copy cetak faktur',
        },
      }),
      tx.setting.upsert({
        where: { key: 'enable_surat_jalan' },
        update: {},
        create: {
          key: 'enable_surat_jalan',
          value: 'true',
          category: 'printer',
          valueType: 'boolean',
          description: 'VB6 bSJ — Cetak surat jalan',
        },
      }),
      tx.setting.upsert({
        where: { key: 'show_barcode_on_invoice' },
        update: {},
        create: {
          key: 'show_barcode_on_invoice',
          value: 'false',
          category: 'printer',
          valueType: 'boolean',
          description: 'VB6 — Tampilkan barcode di faktur',
        },
      }),
      tx.setting.upsert({
        where: { key: 'rounding_method' },
        update: {},
        create: {
          key: 'rounding_method',
          value: 'nearest',
          category: 'general',
          valueType: 'string',
          description: 'VB6 — Metode pembulatan (nearest/floor/ceil)',
        },
      }),
      tx.setting.upsert({
        where: { key: 'min_stock_alert' },
        update: {},
        create: {
          key: 'min_stock_alert',
          value: '10',
          category: 'inventory',
          valueType: 'number',
          description: 'VB6 — Batas stok minimum untuk alert',
        },
      }),
      tx.setting.upsert({
        where: { key: 'enable_multi_warehouse' },
        update: {},
        create: {
          key: 'enable_multi_warehouse',
          value: 'false',
          category: 'inventory',
          valueType: 'boolean',
          description: 'VB6 — Aktifkan multi gudang',
        },
      }),
      tx.setting.upsert({
        where: { key: 'enable_salesman_filter' },
        update: {},
        create: {
          key: 'enable_salesman_filter',
          value: 'true',
          category: 'sales',
          valueType: 'boolean',
          description: 'VB6 — Filter penjualan per salesman',
        },
      }),
      tx.setting.upsert({
        where: { key: 'page_size' },
        update: {},
        create: {
          key: 'page_size',
          value: '20',
          category: 'general',
          valueType: 'number',
          description: 'VB6 Page.txt — Jumlah baris per halaman',
        },
      }),
      tx.setting.upsert({
        where: { key: 'linefeed_count' },
        update: {},
        create: {
          key: 'linefeed_count',
          value: '3',
          category: 'printer',
          valueType: 'number',
          description: 'VB6 Linefeed.txt — Jumlah line feed setelah cetak',
        },
      }),
      tx.setting.upsert({
        where: { key: 'receipt_header' },
        update: {},
        create: {
          key: 'receipt_header',
          value: '',
          category: 'printer',
          valueType: 'string',
          description: 'VB6 INV.txt — Header struk/faktur',
        },
      }),
      tx.setting.upsert({
        where: { key: 'receipt_footer' },
        update: {},
        create: {
          key: 'receipt_footer',
          value: 'Terima kasih atas kunjungan Anda',
          category: 'printer',
          valueType: 'string',
          description: 'VB6 INV.txt — Footer struk/faktur',
        },
      }),
      tx.setting.upsert({
        where: { key: 'show_signature_line' },
        update: {},
        create: {
          key: 'show_signature_line',
          value: 'true',
          category: 'printer',
          valueType: 'boolean',
          description: 'VB6 INV.txt — Tampilkan garis tanda tangan',
        },
      }),
      tx.setting.upsert({
        where: { key: 'enable_pkp' },
        update: {},
        create: {
          key: 'enable_pkp',
          value: 'false',
          category: 'tax',
          valueType: 'boolean',
          description: 'VB6 PKP.txt — Pengusaha Kena Pajak mode',
        },
      }),
      tx.setting.upsert({
        where: { key: 'pkp_name' },
        update: {},
        create: {
          key: 'pkp_name',
          value: '',
          category: 'tax',
          valueType: 'string',
          description: 'VB6 PKP.txt — Nama PKP',
        },
      }),
      tx.setting.upsert({
        where: { key: 'pkp_npwp' },
        update: {},
        create: {
          key: 'pkp_npwp',
          value: '',
          category: 'tax',
          valueType: 'string',
          description: 'VB6 PKP.txt — NPWP PKP',
        },
      }),
      tx.setting.upsert({
        where: { key: 'auto_consolidate_ar' },
        update: {},
        create: {
          key: 'auto_consolidate_ar',
          value: 'false',
          category: 'sales',
          valueType: 'boolean',
          description: 'VB6 — Auto konsolidasi piutang',
        },
      }),
      tx.setting.upsert({
        where: { key: 'max_discount_pct' },
        update: {},
        create: {
          key: 'max_discount_pct',
          value: '100',
          category: 'sales',
          valueType: 'number',
          description: 'VB6 — Maksimal diskon (%) yang diizinkan',
        },
      }),
      tx.setting.upsert({
        where: { key: 'enable_stock_check_on_sale' },
        update: {},
        create: {
          key: 'enable_stock_check_on_sale',
          value: 'true',
          category: 'sales',
          valueType: 'boolean',
          description: 'VB6 — Cek stok saat penjualan',
        },
      }),
      tx.setting.upsert({
        where: { key: 'enable_purchase_return' },
        update: {},
        create: {
          key: 'enable_purchase_return',
          value: 'true',
          category: 'purchases',
          valueType: 'boolean',
          description: 'VB6 — Aktifkan retur pembelian',
        },
      }),
      tx.setting.upsert({
        where: { key: 'enable_sale_return' },
        update: {},
        create: {
          key: 'enable_sale_return',
          value: 'true',
          category: 'sales',
          valueType: 'boolean',
          description: 'VB6 — Aktifkan retur penjualan',
        },
      }),
      tx.setting.upsert({
        where: { key: 'default_due_days' },
        update: {},
        create: {
          key: 'default_due_days',
          value: '30',
          category: 'sales',
          valueType: 'number',
          description: 'VB6 — Default hari jatuh tempo kredit',
        },
      }),
      // Phase 13 Fix 10: zero_transaction setting
      tx.setting.upsert({
        where: { key: 'zero_transaction' },
        update: {},
        create: {
          key: 'zero_transaction',
          value: 'false',
          category: 'sales',
          valueType: 'boolean',
          description: 'Allow zero-value transactions',
        },
      }),
      // Phase 13 Fix 28: Receipt settings
      tx.setting.upsert({
        where: { key: 'receipt_note_1' },
        update: {},
        create: {
          key: 'receipt_note_1',
          value: '',
          category: 'receipt',
          valueType: 'string',
          description: 'Catatan bawah struk baris 1',
        },
      }),
      tx.setting.upsert({
        where: { key: 'receipt_note_2' },
        update: {},
        create: {
          key: 'receipt_note_2',
          value: '',
          category: 'receipt',
          valueType: 'string',
          description: 'Catatan bawah struk baris 2',
        },
      }),
      tx.setting.upsert({
        where: { key: 'receipt_show_points' },
        update: {},
        create: {
          key: 'receipt_show_points',
          value: 'true',
          category: 'receipt',
          valueType: 'boolean',
          description: 'Tampilkan saldo poin di struk',
        },
      }),
      // Phase 14: loyalty + hardware settings
      tx.setting.upsert({
        where: { key: 'loyalty_mode' },
        update: {},
        create: {
          key: 'loyalty_mode',
          value: 'per_item',
          valueType: 'string',
          category: 'loyalty',
          description: 'Mode kalkulasi poin: per_item atau per_transaction',
        },
      }),
      tx.setting.upsert({
        where: { key: 'scanner_mode' },
        update: {},
        create: {
          key: 'scanner_mode',
          value: 'keyboard',
          valueType: 'string',
          category: 'hardware',
          description: 'Mode scanner barcode: keyboard atau serial',
        },
      }),
    ]);

    console.log(`  -> ${settings.length} settings created`);

    // ========================================================================
    // 10. PURCHASE HEADERS + DETAILS (FIFO batches)
    // ========================================================================
    console.log('[11/11] Creating purchases and sale...');

    // Purchase 1: Tunai from PT Indofood, 2026-01-15
    const purchase1 = await tx.purchaseHeader.create({
      data: {
        invoiceNumber: 'PB-2026-0001',
        purchaseDate: new Date('2026-01-15'),
        supplierId: supIndofood.id,
        purchaseType: 'tunai',
        subtotal: 250000,
        total: 250000,
        operator: 'admin',
        settlement: 'lunas',
      },
    });

    const purchaseDetail1 = await tx.purchaseDetail.create({
      data: {
        purchaseHeaderId: purchase1.id,
        productId: prodIndomieGoreng.id,
        purchasePrice: 2500,
        quantity: 100,
        remaining: 60,
        purchaseDate: new Date('2026-01-15'),
        purchaseTime: new Date('1970-01-01T08:00:00Z'),
      },
    });

    // Purchase 2: Kredit from PT Indofood, 2026-02-01
    const purchase2 = await tx.purchaseHeader.create({
      data: {
        invoiceNumber: 'PB-2026-0002',
        purchaseDate: new Date('2026-02-01'),
        supplierId: supIndofood.id,
        purchaseType: 'kredit',
        subtotal: 260000,
        total: 260000,
        operator: 'admin',
        settlement: 'belum_lunas',
        dueDate: new Date('2026-03-03'),
      },
    });

    const purchaseDetail2 = await tx.purchaseDetail.create({
      data: {
        purchaseHeaderId: purchase2.id,
        productId: prodIndomieGoreng.id,
        purchasePrice: 2600,
        quantity: 100,
        remaining: 90,
        discount1: 5,
        purchaseDate: new Date('2026-02-01'),
        purchaseTime: new Date('1970-01-01T10:30:00Z'),
      },
    });

    console.log(
      `  -> 2 purchase headers created: ${purchase1.invoiceNumber}, ${purchase2.invoiceNumber}`,
    );
    console.log(
      `  -> 2 purchase details created (FIFO batches for ${prodIndomieGoreng.name})`,
    );

    // ========================================================================
    // 11. SALE HEADER (customer transaction history)
    // ========================================================================
    const sale1 = await tx.saleHeader.create({
      data: {
        invoiceNumber: 'FJ-2026-0001',
        saleDate: new Date('2026-02-05'),
        saleTime: new Date('1970-01-01T14:30:00Z'),
        paymentType: 'tunai',
        customerId: custJayaAbadi.id,
        subtotal: 35000,
        total: 35000,
        totalPaid: 35000,
        operator: 'kasir1',
        settlement: 'lunas',
      },
    });

    console.log(`  -> 1 sale header created: ${sale1.invoiceNumber}`);

    // ========================================================================
    // SUMMARY
    // ========================================================================
    console.log('\n========================================');
    console.log('  SEED COMPLETE — Summary');
    console.log('========================================');
    console.log(`  Users:            3`);
    console.log(`  Categories:       4 (2 root, 1 child, 1 standalone)`);
    console.log(`  Products:         5 (4 active, 1 inactive)`);
    console.log(`  Product Prices:   5 (3 for Indomie, 2 for Aqua)`);
    console.log(`  Product Aliases:  2 (for Indomie Goreng)`);
    console.log(`  Customers:        3 (1 walk-in, 2 toko)`);
    console.log(`  Suppliers:        2`);
    console.log(`  Salesman:         2 (1 active, 1 inactive)`);
    console.log(`  Settings:         ${settings.length}`);
    console.log(`  Purchases:        2 headers, 2 details (FIFO)`);
    console.log(`  Sales:            1 header`);
    console.log('========================================\n');
  });
}

export default seed;

// Only auto-run when executed directly (e.g., `ts-node prisma/seed.ts`),
// not when imported by E2E tests.
if (require.main === module) {
  seed()
    .catch((e) => {
      console.error(e);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
