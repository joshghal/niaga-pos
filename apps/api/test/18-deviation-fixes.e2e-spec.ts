import * as request from 'supertest';
import { getServer, closeApp, tokens, ids } from './helpers/test-state';

describe('18-deviation-fixes (Phase 9)', () => {
  let server: any;

  beforeAll(async () => {
    server = await getServer();
  });

  afterAll(() => {
    // closeApp() moved to file 19 (last test file)
  });

  // Test state IDs
  let p9SupplierId: string;
  let p9CustomerId: string;
  let p9ProductId: string;
  let p9PurchaseId: string;
  let p9UserId: string;
  let p9SaleId: string;

  // =========================================================================
  // SETUP: Create test entities
  // =========================================================================
  describe('Setup test data', () => {
    it('should create a dedicated supplier for Phase 9 tests', async () => {
      const res = await request(server)
        .post('/api/suppliers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'S-P9-001',
          name: 'Phase 9 Supplier',
          address: 'Test Address',
          phone: '08123456789',
          creditTermDays: 0,
        })
        .expect(201);

      p9SupplierId = res.body.data.id;
      expect(p9SupplierId).toBeTruthy();
    });

    it('should create a dedicated customer for Phase 9 tests', async () => {
      const res = await request(server)
        .post('/api/customers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'C-P9-001',
          name: 'Phase 9 Customer',
          address: 'Test Address',
          phone: '08123456789',
          creditLimit: 5000000,
          creditTermDays: 30,
          priceType: 1,
        })
        .expect(201);

      p9CustomerId = res.body.data.id;
      expect(p9CustomerId).toBeTruthy();
    });

    it('should create a dedicated product for Phase 9 tests', async () => {
      const res = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'BRG-P9-001',
          name: 'Phase 9 Product',
          categoryId: 1,
          unit: 'PCS',
          minSellQty: 10,
          prices: [
            { priceLevel: 1, sellPrice: 10000 },
            { priceLevel: 2, sellPrice: 9500 },
            { priceLevel: 3, sellPrice: 9000 },
            { priceLevel: 4, sellPrice: 8500 },
          ],
        })
        .expect(201);

      p9ProductId = res.body.data.id;
      expect(p9ProductId).toBeTruthy();
    });

    it('should create a purchase to seed FIFO stock (50 units at 5000 each)', async () => {
      const purchaseDate = new Date().toISOString().slice(0, 10);
      const res = await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          supplierId: p9SupplierId,
          purchaseDate,
          purchaseType: 'tunai',
          downPayment: 0,
          discount: 0,
          taxRate: 0,
          details: [
            {
              productId: p9ProductId,
              quantity: 50,
              purchasePrice: 5000,
              sellPrice: 10000,
              discount1: 0,
              taxPct: 0,
            },
          ],
        })
        .expect(201);

      p9PurchaseId = res.body.data.id;
      expect(p9PurchaseId).toBeTruthy();
    });
  });

  // =========================================================================
  // P0-4: Purchase DP Validation (kredit)
  // =========================================================================
  describe('P0-4: Purchase DP validation for kredit', () => {
    it('should reject kredit purchase when downPayment >= total', async () => {
      const purchaseDate = new Date().toISOString().slice(0, 10);
      const res = await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          supplierId: p9SupplierId,
          purchaseDate,
          purchaseType: 'kredit',
          downPayment: 100000,
          discount: 0,
          taxRate: 0,
          details: [
            {
              productId: p9ProductId,
              quantity: 10,
              purchasePrice: 5000,
              sellPrice: 10000,
              discount1: 0,
              taxPct: 0,
            },
          ],
        })
        .expect(400);

      expect(res.body.message).toMatch(/DP tidak boleh >= total untuk pembelian kredit/i);
    });

    it('should accept kredit purchase when downPayment < total', async () => {
      const purchaseDate = new Date().toISOString().slice(0, 10);
      await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          supplierId: p9SupplierId,
          purchaseDate,
          purchaseType: 'kredit',
          downPayment: 25000, // Total = 50000 (10 * 5000)
          discount: 0,
          taxRate: 0,
          details: [
            {
              productId: p9ProductId,
              quantity: 10,
              purchasePrice: 5000,
              sellPrice: 10000,
              discount1: 0,
              taxPct: 0,
            },
          ],
        })
        .expect(201);
    });
  });

  // =========================================================================
  // P1-1: Min Sell Price Check
  // =========================================================================
  describe('P1-1: Min sell price validation', () => {
    beforeAll(async () => {
      // Enable lock_sell_below_cost setting
      await request(server)
        .put('/api/settings')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          settings: [{ key: 'lock_sell_below_cost', value: 'true' }],
        })
        .expect(200);
    });

    afterAll(async () => {
      // Reset setting to default
      await request(server)
        .put('/api/settings')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          settings: [{ key: 'lock_sell_below_cost', value: 'false' }],
        })
        .expect(200);
    });

    it('should allow selling below cost price with ignoreMinPrice flag', async () => {
      const saleDate = new Date().toISOString().slice(0, 10);
      await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          customerId: p9CustomerId,
          saleDate,
          paymentType: 'tunai',
          downPayment: 0,
          discount: 0,
          taxRate: 0,
          items: [
            {
              productId: p9ProductId,
              quantity: 1,
              sellPrice: 4000, // Below cost price (5000)
              discountPct: 0,
              taxPct: 0,
              ignoreMinPrice: true,
            },
          ],
        })
        .expect(201);
    });

    it('should reject selling below cost price without ignoreMinPrice flag', async () => {
      const saleDate = new Date().toISOString().slice(0, 10);
      const res = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          customerId: p9CustomerId,
          saleDate,
          paymentType: 'tunai',
          downPayment: 0,
          discount: 0,
          taxRate: 0,
          items: [
            {
              productId: p9ProductId,
              quantity: 1,
              sellPrice: 4000,
              discountPct: 0,
              taxPct: 0,
              ignoreMinPrice: false,
            },
          ],
        })
        .expect(400);

      expect(res.body.message).toMatch(/harga jual|cost price|minimum/i);
    });
  });

  // =========================================================================
  // P1-2: PPN Tax Cap
  // =========================================================================
  describe('P1-2: PPN tax cap validation', () => {
    it('should reject sale with taxPct > 11 at item level', async () => {
      const saleDate = new Date().toISOString().slice(0, 10);
      const res = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          customerId: p9CustomerId,
          saleDate,
          paymentType: 'tunai',
          downPayment: 0,
          discount: 0,
          taxRate: 0,
          items: [
            {
              productId: p9ProductId,
              quantity: 1,
              sellPrice: 10000,
              discountPct: 0,
              taxPct: 15, // Exceeds @Max(11)
            },
          ],
        })
        .expect(400);

      expect(res.body.message).toContain('items.0.taxPct must not be greater than 11');
    });

    it('should accept sale with taxPct = 11', async () => {
      const saleDate = new Date().toISOString().slice(0, 10);
      await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          customerId: p9CustomerId,
          saleDate,
          paymentType: 'tunai',
          downPayment: 0,
          discount: 0,
          taxRate: 0,
          items: [
            {
              productId: p9ProductId,
              quantity: 1,
              sellPrice: 10000,
              discountPct: 0,
              taxPct: 11,
            },
          ],
        })
        .expect(201);
    });
  });

  // =========================================================================
  // P1-8: Purchase Price Validation
  // =========================================================================
  describe('P1-8: Purchase price validation', () => {
    it('should reject purchase with purchasePrice = 0', async () => {
      const purchaseDate = new Date().toISOString().slice(0, 10);
      const res = await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          supplierId: p9SupplierId,
          purchaseDate,
          purchaseType: 'tunai',
          downPayment: 0,
          discount: 0,
          taxRate: 0,
          details: [
            {
              productId: p9ProductId,
              quantity: 10,
              purchasePrice: 0,
              sellPrice: 10000,
              discount1: 0,
              taxPct: 0,
            },
          ],
        })
        .expect(400);

      expect(res.body.message).toMatch(/purchasePrice|0/i);
    });

    it('should reject purchase with sellPrice < purchasePrice', async () => {
      const purchaseDate = new Date().toISOString().slice(0, 10);
      const res = await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          supplierId: p9SupplierId,
          purchaseDate,
          purchaseType: 'tunai',
          downPayment: 0,
          discount: 0,
          taxRate: 0,
          details: [
            {
              productId: p9ProductId,
              quantity: 10,
              purchasePrice: 10000,
              sellPrice: 9000, // Less than purchase price
              discount1: 0,
              taxPct: 0,
            },
          ],
        })
        .expect(400);

      expect(res.body.message).toMatch(/harga jual.*tidak boleh lebih rendah/i);
    });
  });

  // =========================================================================
  // P1-9: Margin Warning
  // =========================================================================
  describe('P1-9: Margin warning', () => {
    it('should accept purchase with low margin (no hard block)', async () => {
      const purchaseDate = new Date().toISOString().slice(0, 10);
      const res = await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          supplierId: p9SupplierId,
          purchaseDate,
          purchaseType: 'tunai',
          downPayment: 0,
          discount: 0,
          taxRate: 0,
          details: [
            {
              productId: p9ProductId,
              quantity: 10,
              purchasePrice: 10000,
              sellPrice: 10100, // 1% margin
              discount1: 0,
              taxPct: 0,
            },
          ],
        })
        .expect(201);

      // Response may include warnings but should still succeed
      expect(res.body.data).toBeDefined();
    });
  });

  // =========================================================================
  // P1-12: Giro Validation
  // =========================================================================
  describe('P1-12: Giro validation', () => {
    it('should reject giro with amount = 0 (DTO validation)', async () => {
      // Use the actual receivable giro endpoint
      const res = await request(server)
        .post('/api/payments/giros/receivables')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          giroNumber: 'GR-TEST-001',
          customerId: p9CustomerId,
          amount: 0,
          dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
            .toISOString()
            .slice(0, 10),
        })
        .expect(400);

      expect(res.body.message).toContain('Jumlah giro harus lebih dari 0');
    });

    it('should accept valid receivable giro', async () => {
      const futureDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 10);

      const res = await request(server)
        .post('/api/payments/giros/receivables')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          giroNumber: 'GR-TEST-002',
          customerId: p9CustomerId,
          amount: 100000,
          dueDate: futureDate,
        })
        .expect(201);

      expect(res.body.data).toBeDefined();
      expect(res.body.data.id).toBeTruthy();
    });
  });

  // =========================================================================
  // P1-13: Cashier Summary
  // =========================================================================
  describe('P1-13: Cashier summary endpoint', () => {
    it('should return cashier summary with all required fields', async () => {
      const today = new Date().toISOString().slice(0, 10);
      const res = await request(server)
        .get(`/api/finance/cashier-summary?date=${today}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('date');
      expect(res.body).toHaveProperty('salesTotal');
      expect(res.body).toHaveProperty('returnsTotal');
      expect(res.body).toHaveProperty('expensesTotal');
      expect(res.body).toHaveProperty('depositsReceived');
      expect(res.body).toHaveProperty('expectedCash');
      expect(res.body).toHaveProperty('difference');
      expect(typeof res.body.salesTotal).toBe('number');
      expect(typeof res.body.expectedCash).toBe('number');
    });

    it('should return zeros for date with no transactions', async () => {
      const farPastDate = '2020-01-01';
      const res = await request(server)
        .get(`/api/finance/cashier-summary?date=${farPastDate}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(res.body.salesTotal).toBe(0);
      expect(res.body.expectedCash).toBe(0);
    });
  });

  // =========================================================================
  // P1-14: AR Aging Report
  // =========================================================================
  describe('P1-14: AR aging report', () => {
    it('should return AR aging report with buckets and summary', async () => {
      const res = await request(server)
        .get('/api/reports/ar-aging')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('buckets');
      expect(res.body).toHaveProperty('summary');
      expect(res.body.buckets).toHaveProperty('current');
      expect(res.body.buckets).toHaveProperty('days30');
      expect(res.body.buckets).toHaveProperty('days60');
      expect(res.body.buckets).toHaveProperty('days90');
      expect(res.body.buckets).toHaveProperty('over90');

      expect(Array.isArray(res.body.buckets.current)).toBe(true);
      expect(typeof res.body.summary.current).toBe('number');
      expect(typeof res.body.summary.days30).toBe('number');
    });
  });

  // =========================================================================
  // P1-15: AP Aging Report
  // =========================================================================
  describe('P1-15: AP aging report', () => {
    it('should return AP aging report with buckets and summary', async () => {
      const res = await request(server)
        .get('/api/reports/ap-aging')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('buckets');
      expect(res.body).toHaveProperty('summary');
      expect(res.body.buckets).toHaveProperty('current');
      expect(res.body.buckets).toHaveProperty('days30');
      expect(res.body.buckets).toHaveProperty('days60');
      expect(res.body.buckets).toHaveProperty('days90');
      expect(res.body.buckets).toHaveProperty('over90');

      expect(Array.isArray(res.body.buckets.current)).toBe(true);
      expect(typeof res.body.summary.current).toBe('number');
    });
  });

  // =========================================================================
  // P1-16: Stock Card Report
  // =========================================================================
  describe('P1-16: Stock card report', () => {
    it('should return product movement history with data array', async () => {
      const res = await request(server)
        .get(`/api/reports/stock-card?productId=${p9ProductId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('productId');
      expect(res.body).toHaveProperty('data');
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.data.length).toBeGreaterThanOrEqual(1);

      if (res.body.data.length > 0) {
        const entry = res.body.data[0];
        expect(entry).toHaveProperty('date');
        expect(entry).toHaveProperty('type');
        expect(entry).toHaveProperty('reference');
        expect(entry).toHaveProperty('qtyIn');
        expect(entry).toHaveProperty('qtyOut');
        expect(entry).toHaveProperty('unitPrice');
        expect(entry).toHaveProperty('balance');
      }
    });

    it('should return empty data array for product with no movements', async () => {
      const productRes = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'BRG-P9-NOMOVE',
          name: 'No Movement Product',
          categoryId: 1,
          unit: 'PCS',
          minSellQty: 10,
          prices: [{ priceLevel: 1, sellPrice: 10000 }],
        })
        .expect(201);

      const res = await request(server)
        .get(`/api/reports/stock-card?productId=${productRes.body.data.id}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('productId');
      expect(res.body).toHaveProperty('data');
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.data.length).toBe(0);
    });
  });

  // =========================================================================
  // P1-19: Date Validation
  // =========================================================================
  describe('P1-19: Date validation (max_backdate_days)', () => {
    beforeAll(async () => {
      // Set max_backdate_days to 7 for testing
      await request(server)
        .put('/api/settings')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          settings: [{ key: 'max_backdate_days', value: '7' }],
        })
        .expect(200);
    });

    afterAll(async () => {
      // Reset to default (3650)
      await request(server)
        .put('/api/settings')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          settings: [{ key: 'max_backdate_days', value: '3650' }],
        })
        .expect(200);
    });

    it('should reject sale with date too far in the past', async () => {
      const pastDate = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 10);

      const res = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          customerId: p9CustomerId,
          saleDate: pastDate,
          paymentType: 'tunai',
          downPayment: 0,
          discount: 0,
          taxRate: 0,
          items: [
            {
              productId: p9ProductId,
              quantity: 1,
              sellPrice: 10000,
              discountPct: 0,
              taxPct: 0,
            },
          ],
        })
        .expect(400);

      expect(res.body.message).toMatch(/tanggal.*tidak boleh lebih dari.*hari yang lalu/i);
    });

    it('should reject purchase with date too far in the past', async () => {
      const pastDate = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 10);

      const res = await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          supplierId: p9SupplierId,
          purchaseDate: pastDate,
          purchaseType: 'tunai',
          downPayment: 0,
          discount: 0,
          taxRate: 0,
          details: [
            {
              productId: p9ProductId,
              quantity: 10,
              purchasePrice: 5000,
              sellPrice: 10000,
              discount1: 0,
              taxPct: 0,
            },
          ],
        })
        .expect(400);

      expect(res.body.message).toMatch(/tanggal.*tidak boleh lebih dari.*hari yang lalu/i);
    });

    it('should accept sale with date within allowed backdate range', async () => {
      const recentDate = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 10);

      await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          customerId: p9CustomerId,
          saleDate: recentDate,
          paymentType: 'tunai',
          downPayment: 0,
          discount: 0,
          taxRate: 0,
          items: [
            {
              productId: p9ProductId,
              quantity: 1,
              sellPrice: 10000,
              discountPct: 0,
              taxPct: 0,
            },
          ],
        })
        .expect(201);
    });
  });

  // =========================================================================
  // P1-22: User Permissions CRUD
  // =========================================================================
  describe('P1-22: User permissions CRUD', () => {
    beforeAll(async () => {
      // Create a test user for permissions testing
      const res = await request(server)
        .post('/api/users')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          uid: 'testuser-p9',
          fullName: 'Test User Phase 9',
          password: 'pass1234',
          role: 'cashier',
        })
        .expect(201);

      p9UserId = res.body.data.id;
    });

    it('should return permissions array for user', async () => {
      const res = await request(server)
        .get(`/api/users/${p9UserId}/permissions`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(res.body.data).toBeDefined();
      expect(Array.isArray(res.body.data)).toBe(true);
    });

    it('should update user permissions', async () => {
      const res = await request(server)
        .put(`/api/users/${p9UserId}/permissions`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          permissions: [
            { resource: 'sales', action: 'view', granted: true },
            { resource: 'sales', action: 'create', granted: true },
            { resource: 'products', action: 'view', granted: true },
            { resource: 'products', action: 'create', granted: false },
          ],
        })
        .expect(200);

      expect(res.body.message).toMatch(/Permissions updated/i);
    });

    it('should retrieve updated permissions', async () => {
      const res = await request(server)
        .get(`/api/users/${p9UserId}/permissions`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.data.length).toBeGreaterThanOrEqual(4);

      const perm = res.body.data.find(
        (p: any) => p.resource === 'sales' && p.action === 'view',
      );
      expect(perm).toBeDefined();
      expect(perm.granted).toBe(true);
    });
  });

  // =========================================================================
  // P1-10b: Dashboard Overdue Giros
  // =========================================================================
  describe('P1-10b: Dashboard overdue giros field', () => {
    it('should include overdueGiros field in dashboard', async () => {
      const res = await request(server)
        .get('/api/dashboard')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('overdueGiros');
      expect(Array.isArray(res.body.overdueGiros)).toBe(true);
    });
  });

  // =========================================================================
  // EDGE CASES
  // =========================================================================
  describe('Edge cases', () => {
    it('should accept AR payment with giro method', async () => {
      // First create a sale with kredit to generate AR
      const saleDate = new Date().toISOString().slice(0, 10);
      const saleRes = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          customerId: p9CustomerId,
          saleDate,
          paymentType: 'kredit',
          downPayment: 0,
          discount: 0,
          taxRate: 0,
          items: [
            {
              productId: p9ProductId,
              quantity: 1,
              sellPrice: 10000,
              discountPct: 0,
              taxPct: 0,
            },
          ],
        })
        .expect(201);

      const saleHeaderId = saleRes.body.data.id;

      // Pay with giro
      const giroDueDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 10);

      await request(server)
        .post('/api/payments/receivables')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleHeaderId,
          paymentDate: new Date().toISOString().slice(0, 10),
          amount: 10000,
          paymentMethod: 'giro',
          giroNumber: 'GR-AR-001',
          bankName: 'Bank Test',
          giroDueDate,
        })
        .expect(201);
    });

    it('should accept AR payment with transfer + bankName', async () => {
      // Create another kredit sale
      const saleDate = new Date().toISOString().slice(0, 10);
      const saleRes = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          customerId: p9CustomerId,
          saleDate,
          paymentType: 'kredit',
          downPayment: 0,
          discount: 0,
          taxRate: 0,
          items: [
            {
              productId: p9ProductId,
              quantity: 1,
              sellPrice: 10000,
              discountPct: 0,
              taxPct: 0,
            },
          ],
        })
        .expect(201);

      const saleHeaderId = saleRes.body.data.id;

      // Pay with transfer
      await request(server)
        .post('/api/payments/receivables')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleHeaderId,
          paymentDate: new Date().toISOString().slice(0, 10),
          amount: 10000,
          paymentMethod: 'transfer',
          bankName: 'Bank BCA',
        })
        .expect(201);
    });
  });
});
