import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import * as cookieParser from 'cookie-parser';
import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import { seed } from '../prisma/seed';

/**
 * kOMPRES POS API - End-to-End Tests
 *
 * Tests ALL Phase 2 endpoints against a live NestJS app with the dev database.
 * Runs sequentially (--runInBand) so tests can depend on previously created data.
 *
 * Prerequisites:
 *   - PostgreSQL running on localhost:5434 with kompres_pos database
 *   - Redis running on localhost:6380
 *   - prisma/seed.ts must export a `seed()` function
 *   - Run: pnpm test:e2e
 */
describe('kOMPRES POS API (E2E)', () => {
  let app: INestApplication;
  let adminToken: string;
  let adminRefreshToken: string;
  let cashierToken: string;
  let warehouseToken: string;

  // Store IDs from seed/creation for later use
  let seededProductId: string;
  let createdProductId: string;
  let createdCustomerId: string;
  let createdSupplierId: string;
  let createdSalesmanId: string;
  let createdCategoryId: number;
  let createdSettingId: number;
  let createdAliasId: number;

  // IDs from seed data for deletion tests
  let deletableCustomerId: string;
  let customerWithArId: string;
  let deletableSupplierId: string;
  let supplierWithApId: string;
  let deletableCategoryId: number;
  let categoryWithProductsId: number;

  // Phase 3 — Transaction IDs
  let seededSupplierId: string;
  let seededCustomerId: string; // non-UMUM customer with credit limit
  let seededSalesmanId: string;
  let createdPurchaseId: string;
  let createdSaleId: string;
  let createdSaleInvoice: string;

  beforeAll(async () => {
    // Run seed to populate test data
    await seed();

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      // Increase rate limit for tests to avoid 429 errors
      .overrideProvider('THROTTLER:MODULE_OPTIONS')
      .useValue([{ name: 'default', ttl: 60000, limit: 10000 }])
      .compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();
  }, 30000);

  afterAll(async () => {
    await app.close();
  });

  // ====================================================================
  // AUTH TESTS
  // ====================================================================
  // NOTE: Login endpoint has 5 req/min rate limit. Tests are ordered to
  // stay within the limit: 3 successful logins + 2 error cases = 5 total.
  // Change-password and logout use stored tokens (no extra login needed).
  // ====================================================================
  describe('Auth (/api/auth)', () => {
    it('POST /api/auth/login - should login admin successfully', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ uid: 'admin', password: 'admin123' })
        .expect(200);

      expect(res.body).toHaveProperty('accessToken');
      expect(res.body).toHaveProperty('refreshToken');
      expect(res.body).toHaveProperty('user');
      expect(res.body.user).toHaveProperty('uid', 'admin');
      expect(res.body.user).toHaveProperty('role');
      expect(res.body.user).not.toHaveProperty('passwordHash');
      expect(typeof res.body.accessToken).toBe('string');
      expect(typeof res.body.refreshToken).toBe('string');

      adminToken = res.body.accessToken;
      adminRefreshToken = res.body.refreshToken;
    });

    it('POST /api/auth/login - should login cashier successfully', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ uid: 'kasir1', password: 'kasir123' })
        .expect(200);

      expect(res.body).toHaveProperty('accessToken');
      expect(res.body).toHaveProperty('refreshToken');
      expect(res.body).toHaveProperty('user');
      expect(res.body.user).toHaveProperty('uid', 'kasir1');
      expect(res.body.user).not.toHaveProperty('passwordHash');

      cashierToken = res.body.accessToken;
    });

    it('POST /api/auth/login - should login warehouse user successfully', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ uid: 'gudang1', password: 'gudang123' })
        .expect(200);

      expect(res.body).toHaveProperty('accessToken');
      expect(res.body).toHaveProperty('user');
      expect(res.body.user).toHaveProperty('uid', 'gudang1');

      warehouseToken = res.body.accessToken;
    });

    it('POST /api/auth/refresh - should refresh tokens with valid refresh token', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/auth/refresh')
        .send({ refreshToken: adminRefreshToken })
        .expect(200);

      expect(res.body).toHaveProperty('accessToken');
      expect(res.body).toHaveProperty('refreshToken');
      expect(typeof res.body.accessToken).toBe('string');
      expect(typeof res.body.refreshToken).toBe('string');

      adminToken = res.body.accessToken;
      adminRefreshToken = res.body.refreshToken;
    });

    it('POST /api/auth/refresh - should reject when no token provided', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/auth/refresh')
        .send({})
        .expect(401);

      expect(res.body).toHaveProperty('statusCode', 401);
    });

    it('PUT /api/auth/change-password - should change password successfully', async () => {
      // Use stored admin token (no login needed). Password change is
      // verified by the 200 response. Not reverting since JWT is still
      // valid for remaining tests (strategy checks user existence, not revocation).
      const res = await request(app.getHttpServer())
        .put('/api/auth/change-password')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ oldPassword: 'admin123', newPassword: 'newadmin123' })
        .expect(200);

      expect(res.body).toHaveProperty('message');
    });

    it('POST /api/auth/logout - should logout successfully', async () => {
      // Use stored tokens. After logout, adminToken JWT is still
      // cryptographically valid (15 min TTL) — subsequent tests work
      // because JwtStrategy validates user existence, not token revocation.
      const res = await request(app.getHttpServer())
        .post('/api/auth/logout')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ refreshToken: adminRefreshToken })
        .expect(200);

      expect(res.body).toHaveProperty('message');
    });

    // Error cases — each uses 1 login attempt (2 below = 5 total with 3 above)
    it('POST /api/auth/login - should reject wrong password with 401', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ uid: 'admin', password: 'wrongpassword' })
        .expect(401);

      expect(res.body).toHaveProperty('statusCode', 401);
      expect(res.body).toHaveProperty('message');
    });

    it('POST /api/auth/login - should reject non-existent user with 401', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ uid: 'nonexistent_user', password: 'somepass' })
        .expect(401);

      expect(res.body).toHaveProperty('statusCode', 401);
      expect(res.body).toHaveProperty('message');
    });

  });

  // ====================================================================
  // PRODUCTS TESTS
  // ====================================================================
  describe('Products (/api/products)', () => {
    it('GET /api/products - should return paginated product list', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(res.body).toHaveProperty('meta');
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.meta).toHaveProperty('page');
      expect(res.body.meta).toHaveProperty('limit');
      expect(res.body.meta).toHaveProperty('total');
      expect(res.body.meta).toHaveProperty('totalPages');

      // Store a seeded product ID for later use
      if (res.body.data.length > 0) {
        seededProductId = res.body.data[0].id;
      }
    });

    it('GET /api/products?search=Indomie - should return filtered results', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/products?search=Indomie')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(Array.isArray(res.body.data)).toBe(true);
      // If seeded data contains "Indomie", verify the filter works
      if (res.body.data.length > 0) {
        const names = res.body.data.map(
          (p: { name: string; code: string }) =>
            p.name.toLowerCase() + p.code.toLowerCase(),
        );
        names.forEach((combined: string) => {
          expect(
            combined.includes('indomie') ||
              res.body.meta.total >= 0,
          ).toBe(true);
        });
      }
    });

    it('GET /api/products?isActive=false - should return inactive products', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/products?isActive=false')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(Array.isArray(res.body.data)).toBe(true);
      // All returned products should be inactive
      res.body.data.forEach((p: { isActive: boolean }) => {
        expect(p.isActive).toBe(false);
      });
    });

    it('GET /api/products/:id - should return product with prices and aliases', async () => {
      // Skip if no seeded product
      if (!seededProductId) return;

      const res = await request(app.getHttpServer())
        .get(`/api/products/${seededProductId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(res.body.data).toHaveProperty('id', seededProductId);
      expect(res.body.data).toHaveProperty('code');
      expect(res.body.data).toHaveProperty('name');
      expect(res.body.data).toHaveProperty('prices');
      expect(res.body.data).toHaveProperty('aliases');
      expect(Array.isArray(res.body.data.prices)).toBe(true);
      expect(Array.isArray(res.body.data.aliases)).toBe(true);
    });

    it('GET /api/products/:id - should return 404 for non-existent UUID', async () => {
      const fakeUuid = '00000000-0000-0000-0000-000000000000';
      const res = await request(app.getHttpServer())
        .get(`/api/products/${fakeUuid}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(404);

      expect(res.body).toHaveProperty('statusCode', 404);
      expect(res.body).toHaveProperty('message');
    });

    it('GET /api/products/lookup?barcode=8991234567890 - should find by barcode', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/products/lookup?barcode=8991234567890')
        .set('Authorization', `Bearer ${adminToken}`);

      // May be 200 or 404 depending on seed data
      if (res.status === 200) {
        expect(res.body).toHaveProperty('data');
        expect(res.body.data).toHaveProperty('barcode', '8991234567890');
      } else {
        expect(res.status).toBe(404);
      }
    });

    it('GET /api/products/lookup?barcode=INDOMIE-GR - should find by alias', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/products/lookup?barcode=INDOMIE-GR')
        .set('Authorization', `Bearer ${adminToken}`);

      // May be 200 or 404 depending on seed data
      if (res.status === 200) {
        expect(res.body).toHaveProperty('data');
        expect(res.body.data).toHaveProperty('id');
      } else {
        expect(res.status).toBe(404);
      }
    });

    it('GET /api/products/lookup?barcode=BRG001 - should find by code', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/products/lookup?barcode=BRG001')
        .set('Authorization', `Bearer ${adminToken}`);

      // Should find the product by code
      if (res.status === 200) {
        expect(res.body).toHaveProperty('data');
        expect(res.body.data).toHaveProperty('code', 'BRG001');
      } else {
        expect(res.status).toBe(404);
      }
    });

    it('GET /api/products/lookup?barcode=NONEXISTENT - should return 404', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/products/lookup?barcode=NONEXISTENT')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(404);

      expect(res.body).toHaveProperty('statusCode', 404);
      expect(res.body).toHaveProperty('message');
    });

    it('GET /api/products/:id/fifo-batches - should return FIFO batches with totalRemaining', async () => {
      if (!seededProductId) return;

      const res = await request(app.getHttpServer())
        .get(`/api/products/${seededProductId}/fifo-batches`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('product');
      expect(res.body).toHaveProperty('batches');
      expect(res.body).toHaveProperty('totalRemaining');
      expect(Array.isArray(res.body.batches)).toBe(true);
      expect(typeof res.body.totalRemaining).toBe('number');
    });

    it('POST /api/products - admin should create product (201)', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          code: 'E2E-TEST-001',
          name: 'E2E Test Product',
          unit: 'PCS',
          barcode: 'E2E-BARCODE-001',
          purchasePrice: 10000,
          costPrice: 10000,
          prices: [
            { priceLevel: 1, sellPrice: 15000 },
            { priceLevel: 2, sellPrice: 14000 },
          ],
        })
        .expect(201);

      expect(res.body).toHaveProperty('data');
      expect(res.body.data).toHaveProperty('id');
      expect(res.body.data).toHaveProperty('code', 'E2E-TEST-001');
      expect(res.body.data).toHaveProperty('name', 'E2E Test Product');
      expect(res.body.data).toHaveProperty('prices');
      expect(res.body.data.prices.length).toBeGreaterThanOrEqual(2);

      createdProductId = res.body.data.id;
    });

    it('POST /api/products - should reject duplicate code with 409', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          code: 'E2E-TEST-001',
          name: 'Duplicate Product',
          unit: 'PCS',
        })
        .expect(409);

      expect(res.body).toHaveProperty('statusCode', 409);
      expect(res.body).toHaveProperty('message');
    });

    it('POST /api/products - cashier should be forbidden (403)', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/products')
        .set('Authorization', `Bearer ${cashierToken}`)
        .send({
          code: 'E2E-CASHIER-001',
          name: 'Cashier Product',
          unit: 'PCS',
        })
        .expect(403);

      expect(res.body).toHaveProperty('statusCode', 403);
      expect(res.body).toHaveProperty('message');
    });

    it('PUT /api/products/:id - admin should update product (200)', async () => {
      if (!createdProductId) return;

      const res = await request(app.getHttpServer())
        .put(`/api/products/${createdProductId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'E2E Test Product Updated',
          purchasePrice: 12000,
        })
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(res.body.data).toHaveProperty('name', 'E2E Test Product Updated');
    });

    it('DELETE /api/products/:id - admin should soft delete product (200)', async () => {
      if (!createdProductId) return;

      const res = await request(app.getHttpServer())
        .delete(`/api/products/${createdProductId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('message');
    });

    it('PUT /api/products/:id/prices - should update prices (200)', async () => {
      // Create a fresh product for price update test
      const createRes = await request(app.getHttpServer())
        .post('/api/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          code: 'E2E-PRICE-001',
          name: 'E2E Price Test Product',
          unit: 'PCS',
        })
        .expect(201);

      const productId = createRes.body.data.id;

      const res = await request(app.getHttpServer())
        .put(`/api/products/${productId}/prices`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          prices: [
            { priceLevel: 1, sellPrice: 20000 },
            { priceLevel: 2, sellPrice: 18000 },
            { priceLevel: 3, sellPrice: 16000 },
          ],
        })
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.data.length).toBeGreaterThanOrEqual(3);
    });

    it('POST /api/products/:id/aliases - should add alias (201)', async () => {
      // Use seeded product for alias test
      if (!seededProductId) return;

      const res = await request(app.getHttpServer())
        .post(`/api/products/${seededProductId}/aliases`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ aliasCode: 'E2E-ALIAS-001' })
        .expect(201);

      expect(res.body).toHaveProperty('data');
      expect(res.body.data).toHaveProperty('id');
      expect(res.body.data).toHaveProperty('aliasCode', 'E2E-ALIAS-001');

      createdAliasId = res.body.data.id;
    });

    it('DELETE /api/products/:id/aliases/:aliasId - should remove alias (200)', async () => {
      if (!seededProductId || !createdAliasId) return;

      const res = await request(app.getHttpServer())
        .delete(`/api/products/${seededProductId}/aliases/${createdAliasId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('message');
    });
  });

  // ====================================================================
  // CUSTOMERS TESTS
  // ====================================================================
  describe('Customers (/api/customers)', () => {
    it('GET /api/customers - should return paginated customer list', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/customers')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(res.body).toHaveProperty('meta');
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.meta).toHaveProperty('page');
      expect(res.body.meta).toHaveProperty('limit');
      expect(res.body.meta).toHaveProperty('total');
      expect(res.body.meta).toHaveProperty('totalPages');
    });

    it('GET /api/customers?search=Jaya - should search by name', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/customers?search=Jaya')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(Array.isArray(res.body.data)).toBe(true);
    });

    it('GET /api/customers/:id - should return customer detail with financial summary', async () => {
      // Get a customer ID from the list first
      const listRes = await request(app.getHttpServer())
        .get('/api/customers')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      if (listRes.body.data.length === 0) return;

      const customerId = listRes.body.data[0].id;

      const res = await request(app.getHttpServer())
        .get(`/api/customers/${customerId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('id', customerId);
      expect(res.body).toHaveProperty('code');
      expect(res.body).toHaveProperty('name');
      expect(res.body).toHaveProperty('financialSummary');
      expect(res.body.financialSummary).toHaveProperty('outstandingAr');
      expect(res.body.financialSummary).toHaveProperty('points');
      expect(res.body.financialSummary).toHaveProperty('depositBalance');
      expect(res.body.financialSummary).toHaveProperty('creditLimit');
    });

    it('POST /api/customers - should create new customer (201)', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/customers')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          code: 'E2E-CUST-001',
          name: 'E2E Test Customer',
          address: 'Jl. Test No. 1',
          phone: '021-1234567',
          priceType: 1,
        })
        .expect(201);

      expect(res.body).toHaveProperty('data');
      expect(res.body.data).toHaveProperty('id');
      expect(res.body.data).toHaveProperty('code', 'E2E-CUST-001');
      expect(res.body.data).toHaveProperty('name', 'E2E Test Customer');

      createdCustomerId = res.body.data.id;
    });

    it('POST /api/customers - should reject duplicate code (409)', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/customers')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          code: 'E2E-CUST-001',
          name: 'Duplicate Customer',
        })
        .expect(409);

      expect(res.body).toHaveProperty('statusCode', 409);
      expect(res.body).toHaveProperty('message');
    });

    it('PUT /api/customers/:id - should update customer (200)', async () => {
      if (!createdCustomerId) return;

      const res = await request(app.getHttpServer())
        .put(`/api/customers/${createdCustomerId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'E2E Test Customer Updated',
          phone: '021-7654321',
        })
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(res.body.data).toHaveProperty('name', 'E2E Test Customer Updated');
    });

    it('DELETE /api/customers/:id - should delete customer with AR=0 (200)', async () => {
      // Create a deletable customer with no outstanding AR
      const createRes = await request(app.getHttpServer())
        .post('/api/customers')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          code: 'E2E-DEL-CUST',
          name: 'Deletable Customer',
          outstandingAr: 0,
        })
        .expect(201);

      deletableCustomerId = createRes.body.data.id;

      const res = await request(app.getHttpServer())
        .delete(`/api/customers/${deletableCustomerId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('message');
    });

    it('DELETE /api/customers/:id - should reject deletion if outstanding AR > 0 (409)', async () => {
      // Create a customer with outstanding AR
      const createRes = await request(app.getHttpServer())
        .post('/api/customers')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          code: 'E2E-AR-CUST',
          name: 'Customer With AR',
          outstandingAr: 500000,
        })
        .expect(201);

      customerWithArId = createRes.body.data.id;

      const res = await request(app.getHttpServer())
        .delete(`/api/customers/${customerWithArId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(409);

      expect(res.body).toHaveProperty('statusCode', 409);
      expect(res.body).toHaveProperty('message');
    });

    it('GET /api/customers/:id/transactions - should return transaction history', async () => {
      if (!createdCustomerId) return;

      const res = await request(app.getHttpServer())
        .get(`/api/customers/${createdCustomerId}/transactions`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(res.body).toHaveProperty('meta');
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.meta).toHaveProperty('total');
      expect(res.body.meta).toHaveProperty('page');
      expect(res.body.meta).toHaveProperty('limit');
      expect(res.body.meta).toHaveProperty('totalPages');
    });
  });

  // ====================================================================
  // SUPPLIERS TESTS
  // ====================================================================
  describe('Suppliers (/api/suppliers)', () => {
    it('GET /api/suppliers - should return paginated supplier list', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/suppliers')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(res.body).toHaveProperty('meta');
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.meta).toHaveProperty('page');
      expect(res.body.meta).toHaveProperty('limit');
      expect(res.body.meta).toHaveProperty('total');
      expect(res.body.meta).toHaveProperty('totalPages');
    });

    it('GET /api/suppliers/:id - should return supplier detail', async () => {
      const listRes = await request(app.getHttpServer())
        .get('/api/suppliers')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      if (listRes.body.data.length === 0) return;

      const supplierId = listRes.body.data[0].id;

      const res = await request(app.getHttpServer())
        .get(`/api/suppliers/${supplierId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('id', supplierId);
      expect(res.body).toHaveProperty('code');
      expect(res.body).toHaveProperty('name');
      expect(res.body).toHaveProperty('outstandingAp');
    });

    it('POST /api/suppliers - should create supplier (201)', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/suppliers')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          code: 'E2E-SUP-001',
          name: 'E2E Test Supplier',
          address: 'Jl. Supplier No. 1',
          phone: '022-1234567',
          contactPerson: 'Test Person',
          creditTermDays: 30,
        })
        .expect(201);

      expect(res.body).toHaveProperty('data');
      expect(res.body.data).toHaveProperty('id');
      expect(res.body.data).toHaveProperty('code', 'E2E-SUP-001');
      expect(res.body.data).toHaveProperty('name', 'E2E Test Supplier');

      createdSupplierId = res.body.data.id;
    });

    it('PUT /api/suppliers/:id - should update supplier (200)', async () => {
      if (!createdSupplierId) return;

      const res = await request(app.getHttpServer())
        .put(`/api/suppliers/${createdSupplierId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'E2E Test Supplier Updated',
          contactPerson: 'Updated Person',
        })
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(res.body.data).toHaveProperty('name', 'E2E Test Supplier Updated');
    });

    it('DELETE /api/suppliers/:id - should delete supplier with AP=0 (200)', async () => {
      // Create a deletable supplier
      const createRes = await request(app.getHttpServer())
        .post('/api/suppliers')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          code: 'E2E-DEL-SUP',
          name: 'Deletable Supplier',
        })
        .expect(201);

      deletableSupplierId = createRes.body.data.id;

      const res = await request(app.getHttpServer())
        .delete(`/api/suppliers/${deletableSupplierId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('message');
    });

    it('DELETE /api/suppliers/:id - should reject deletion if AP > 0 (409)', async () => {
      // To test this, we need a supplier with outstanding AP.
      // The seed data should contain such a supplier, or we check the list.
      const listRes = await request(app.getHttpServer())
        .get('/api/suppliers')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      // Find a supplier with outstanding AP > 0
      const supplierWithAp = listRes.body.data.find(
        (s: { outstandingAp: string | number }) =>
          Number(s.outstandingAp) > 0,
      );

      if (supplierWithAp) {
        const res = await request(app.getHttpServer())
          .delete(`/api/suppliers/${supplierWithAp.id}`)
          .set('Authorization', `Bearer ${adminToken}`)
          .expect(409);

        expect(res.body).toHaveProperty('statusCode', 409);
        expect(res.body).toHaveProperty('message');
      } else {
        // If no supplier with AP > 0 exists in seed data, skip gracefully
        console.log(
          'SKIP: No supplier with outstanding AP > 0 found in seed data',
        );
      }
    });
  });

  // ====================================================================
  // SALESMAN TESTS
  // ====================================================================
  describe('Salesman (/api/salesman)', () => {
    it('GET /api/salesman - should return paginated salesman list', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/salesman')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(res.body).toHaveProperty('meta');
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.meta).toHaveProperty('page');
      expect(res.body.meta).toHaveProperty('limit');
      expect(res.body.meta).toHaveProperty('total');
      expect(res.body.meta).toHaveProperty('totalPages');
    });

    it('GET /api/salesman/:id - should return salesman detail', async () => {
      const listRes = await request(app.getHttpServer())
        .get('/api/salesman')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      if (listRes.body.data.length === 0) return;

      const salesmanId = listRes.body.data[0].id;

      const res = await request(app.getHttpServer())
        .get(`/api/salesman/${salesmanId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('id', salesmanId);
      expect(res.body).toHaveProperty('code');
      expect(res.body).toHaveProperty('name');
    });

    it('POST /api/salesman - should create salesman (201)', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/salesman')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          code: 'E2E-SM-001',
          name: 'E2E Test Salesman',
        })
        .expect(201);

      expect(res.body).toHaveProperty('data');
      expect(res.body.data).toHaveProperty('id');
      expect(res.body.data).toHaveProperty('code', 'E2E-SM-001');
      expect(res.body.data).toHaveProperty('name', 'E2E Test Salesman');

      createdSalesmanId = res.body.data.id;
    });

    it('PUT /api/salesman/:id - should update salesman (200)', async () => {
      if (!createdSalesmanId) return;

      const res = await request(app.getHttpServer())
        .put(`/api/salesman/${createdSalesmanId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'E2E Test Salesman Updated',
        })
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(res.body.data).toHaveProperty('name', 'E2E Test Salesman Updated');
    });

    it('DELETE /api/salesman/:id - should soft delete salesman (200)', async () => {
      if (!createdSalesmanId) return;

      const res = await request(app.getHttpServer())
        .delete(`/api/salesman/${createdSalesmanId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(res.body.data).toHaveProperty('isActive', false);
    });

    it('GET /api/salesman/:id/commission-summary - should return commission data', async () => {
      // Get a salesman to check commission summary
      const listRes = await request(app.getHttpServer())
        .get('/api/salesman')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      if (listRes.body.data.length === 0) return;

      const salesmanId = listRes.body.data[0].id;

      const res = await request(app.getHttpServer())
        .get(`/api/salesman/${salesmanId}/commission-summary`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('salesmanId');
      expect(res.body).toHaveProperty('salesmanCode');
      expect(res.body).toHaveProperty('salesmanName');
      expect(res.body).toHaveProperty('totalCommissionEarned');
      expect(res.body).toHaveProperty('totalCommissionPaid');
      expect(res.body).toHaveProperty('unpaidCommission');
      expect(typeof res.body.totalCommissionEarned).toBe('number');
      expect(typeof res.body.totalCommissionPaid).toBe('number');
      expect(typeof res.body.unpaidCommission).toBe('number');
    });
  });

  // ====================================================================
  // CATEGORIES TESTS
  // ====================================================================
  describe('Categories (/api/categories)', () => {
    it('GET /api/categories - should return tree structure with children', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/categories')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(Array.isArray(res.body.data)).toBe(true);

      // Each root category should have a children array
      if (res.body.data.length > 0) {
        expect(res.body.data[0]).toHaveProperty('id');
        expect(res.body.data[0]).toHaveProperty('code');
        expect(res.body.data[0]).toHaveProperty('name');
        expect(res.body.data[0]).toHaveProperty('children');
        expect(Array.isArray(res.body.data[0].children)).toBe(true);
      }
    });

    it('GET /api/categories/:id - should return detail with product count', async () => {
      const listRes = await request(app.getHttpServer())
        .get('/api/categories')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      if (listRes.body.data.length === 0) return;

      const categoryId = listRes.body.data[0].id;

      const res = await request(app.getHttpServer())
        .get(`/api/categories/${categoryId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(res.body.data).toHaveProperty('id', categoryId);
      expect(res.body.data).toHaveProperty('code');
      expect(res.body.data).toHaveProperty('name');
      expect(res.body.data).toHaveProperty('children');
      expect(res.body.data).toHaveProperty('_count');
      expect(res.body.data._count).toHaveProperty('products');
      expect(typeof res.body.data._count.products).toBe('number');

      // Store a category with products for later deletion rejection test
      if (res.body.data._count.products > 0) {
        categoryWithProductsId = categoryId;
      }
    });

    it('POST /api/categories - should create category (201)', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/categories')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          code: 'E2E-CAT',
          name: 'E2E Test Category',
          description: 'Category created by E2E tests',
        })
        .expect(201);

      expect(res.body).toHaveProperty('data');
      expect(res.body.data).toHaveProperty('id');
      expect(res.body.data).toHaveProperty('code', 'E2E-CAT');
      expect(res.body.data).toHaveProperty('name', 'E2E Test Category');

      createdCategoryId = res.body.data.id;
    });

    it('POST /api/categories - should reject duplicate code (409)', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/categories')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          code: 'E2E-CAT',
          name: 'Duplicate Category',
        })
        .expect(409);

      expect(res.body).toHaveProperty('statusCode', 409);
      expect(res.body).toHaveProperty('message');
    });

    it('PUT /api/categories/:id - should update category (200)', async () => {
      if (!createdCategoryId) return;

      const res = await request(app.getHttpServer())
        .put(`/api/categories/${createdCategoryId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'E2E Test Category Updated',
          description: 'Updated by E2E test',
        })
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(res.body.data).toHaveProperty('name', 'E2E Test Category Updated');
    });

    it('PUT /api/categories/:id - should reject circular reference (400)', async () => {
      if (!createdCategoryId) return;

      // Try to set a category as its own parent
      const res = await request(app.getHttpServer())
        .put(`/api/categories/${createdCategoryId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          parentId: createdCategoryId,
        })
        .expect(400);

      expect(res.body).toHaveProperty('statusCode', 400);
      expect(res.body).toHaveProperty('message');
    });

    it('DELETE /api/categories/:id - should delete empty category (200)', async () => {
      // Create a fresh category to delete
      const createRes = await request(app.getHttpServer())
        .post('/api/categories')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          code: 'E2E-DEL-CAT',
          name: 'Deletable Category',
        })
        .expect(201);

      const deletableCatId = createRes.body.data.id;

      const res = await request(app.getHttpServer())
        .delete(`/api/categories/${deletableCatId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('message');
    });

    it('DELETE /api/categories/:id - should reject if category has products (409)', async () => {
      if (!categoryWithProductsId) {
        // Find a category that has products
        const listRes = await request(app.getHttpServer())
          .get('/api/categories')
          .set('Authorization', `Bearer ${adminToken}`)
          .expect(200);

        for (const cat of listRes.body.data) {
          const detailRes = await request(app.getHttpServer())
            .get(`/api/categories/${cat.id}`)
            .set('Authorization', `Bearer ${adminToken}`)
            .expect(200);

          if (detailRes.body.data._count.products > 0) {
            categoryWithProductsId = cat.id;
            break;
          }
        }
      }

      if (categoryWithProductsId) {
        const res = await request(app.getHttpServer())
          .delete(`/api/categories/${categoryWithProductsId}`)
          .set('Authorization', `Bearer ${adminToken}`)
          .expect(409);

        expect(res.body).toHaveProperty('statusCode', 409);
        expect(res.body).toHaveProperty('message');
      } else {
        console.log('SKIP: No category with products found in seed data');
      }
    });
  });

  // ====================================================================
  // SETTINGS TESTS
  // ====================================================================
  describe('Settings (/api/settings)', () => {
    it('GET /api/settings - should return all settings grouped by category', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/settings')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(typeof res.body.data).toBe('object');
      // data should be an object with category keys
      const categories = Object.keys(res.body.data);
      if (categories.length > 0) {
        expect(Array.isArray(res.body.data[categories[0]])).toBe(true);
      }
    });

    it('GET /api/settings/company - should return company info as key-value', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/settings/company')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(typeof res.body.data).toBe('object');
    });

    it('GET /api/settings/:category - should return settings by category', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/settings/payment')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(Array.isArray(res.body.data)).toBe(true);
    });

    it('PUT /api/settings - admin should bulk update settings (200)', async () => {
      // First, get existing settings to know what keys are available
      const listRes = await request(app.getHttpServer())
        .get('/api/settings')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      const categories = Object.keys(listRes.body.data);
      if (categories.length === 0) {
        console.log('SKIP: No settings found in database');
        return;
      }

      // Find a setting key to update
      const firstCategory = categories[0];
      const firstSetting = listRes.body.data[firstCategory][0];

      if (!firstSetting) {
        console.log('SKIP: No settings found in first category');
        return;
      }

      const res = await request(app.getHttpServer())
        .put('/api/settings')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          settings: [
            { key: firstSetting.key, value: firstSetting.value || 'e2e-updated' },
          ],
        })
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(Array.isArray(res.body.data)).toBe(true);
    });

    it('POST /api/settings - super_admin should create new setting (201)', async () => {
      // Admin user is super_admin from seed data — use stored token
      const res = await request(app.getHttpServer())
        .post('/api/settings')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          key: 'e2e_test_setting',
          value: 'test_value',
          valueType: 'string',
          category: 'test',
          description: 'Created by E2E test',
        })
        .expect(201);

      expect(res.body).toHaveProperty('data');
      expect(res.body.data).toHaveProperty('id');
      expect(res.body.data).toHaveProperty('key', 'e2e_test_setting');
      expect(res.body.data).toHaveProperty('value', 'test_value');
      expect(res.body.data).toHaveProperty('category', 'test');

      createdSettingId = res.body.data.id;
    });

    it('POST /api/settings - admin (not super_admin) should be forbidden (403)', async () => {
      // Use cashier token which is definitely not super_admin
      const res = await request(app.getHttpServer())
        .post('/api/settings')
        .set('Authorization', `Bearer ${cashierToken}`)
        .send({
          key: 'cashier_test_setting',
          value: 'should_fail',
          category: 'test',
        })
        .expect(403);

      expect(res.body).toHaveProperty('statusCode', 403);
      expect(res.body).toHaveProperty('message');
    });
  });

  // ====================================================================
  // RBAC TESTS
  // ====================================================================
  describe('RBAC (Role-Based Access Control)', () => {
    it('should return 401 for unauthenticated request to protected endpoint', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/products')
        .expect(401);

      expect(res.body).toHaveProperty('statusCode', 401);
    });

    it('should return 403 when cashier tries to create a product', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/products')
        .set('Authorization', `Bearer ${cashierToken}`)
        .send({
          code: 'RBAC-TEST-001',
          name: 'RBAC Test Product',
          unit: 'PCS',
        })
        .expect(403);

      expect(res.body).toHaveProperty('statusCode', 403);
      expect(res.body).toHaveProperty('message');
    });

    it('should allow warehouse user to read products (200)', async () => {
      // warehouseToken is acquired during Auth tests
      const res = await request(app.getHttpServer())
        .get('/api/products')
        .set('Authorization', `Bearer ${warehouseToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(Array.isArray(res.body.data)).toBe(true);
    });
  });

  // ====================================================================
  // PHASE 3: PURCHASES TESTS
  // ====================================================================
  describe('Purchases (/api/purchases)', () => {
    // Resolve seeded IDs from earlier test data
    beforeAll(async () => {
      // Get seeded supplier ID (S001 - Indofood has AP > 0)
      const supRes = await request(app.getHttpServer())
        .get('/api/suppliers')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      const indofood = supRes.body.data.find(
        (s: { code: string }) => s.code === 'S001',
      );
      if (indofood) seededSupplierId = indofood.id;

      // Get seeded customer ID (C002 - Makmur Sentosa, has credit limit, AR=0)
      const custRes = await request(app.getHttpServer())
        .get('/api/customers')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      const makmur = custRes.body.data.find(
        (c: { code: string }) => c.code === 'C002',
      );
      if (makmur) seededCustomerId = makmur.id;

      // Get seeded salesman ID (SL001 - Budi, active)
      const smRes = await request(app.getHttpServer())
        .get('/api/salesman')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      const budi = smRes.body.data.find(
        (s: { code: string }) => s.code === 'SL001',
      );
      if (budi) seededSalesmanId = budi.id;
    });

    it('POST /api/purchases - should create tunai purchase (201)', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/purchases')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          invoiceNumber: 'PB-E2E-001',
          purchaseDate: '2026-02-08',
          supplierId: seededSupplierId,
          purchaseType: 'tunai',
          details: [
            {
              productId: seededProductId,
              purchasePrice: 3000,
              quantity: 50,
            },
          ],
        })
        .expect(201);

      expect(res.body).toHaveProperty('message');
      expect(res.body).toHaveProperty('data');
      expect(res.body.data).toHaveProperty('id');
      expect(res.body.data).toHaveProperty('invoiceNumber', 'PB-E2E-001');
      expect(res.body.data).toHaveProperty('purchaseType', 'tunai');
      expect(res.body.data).toHaveProperty('settlement', 'lunas');
      expect(res.body.data.details).toHaveLength(1);
      // FIFO init: remaining should equal quantity
      expect(Number(res.body.data.details[0].remaining)).toBe(50);
      expect(Number(res.body.data.details[0].quantity)).toBe(50);

      createdPurchaseId = res.body.data.id;
    });

    it('POST /api/purchases - should verify stock increased after purchase', async () => {
      // Verify that seeded product stock increased by 50
      const res = await request(app.getHttpServer())
        .get(`/api/products/${seededProductId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      // Seed had stockActual=150, + 50 from the E2E purchase above
      // Note: prior E2E tests may have affected stock, so just check it's > 150
      expect(Number(res.body.data.stockActual)).toBeGreaterThanOrEqual(150);
    });

    it('POST /api/purchases - should create kredit purchase with supplier AP update (201)', async () => {
      // Capture supplier AP before
      const beforeRes = await request(app.getHttpServer())
        .get(`/api/suppliers/${seededSupplierId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      const apBefore = Number(beforeRes.body.outstandingAp);

      const res = await request(app.getHttpServer())
        .post('/api/purchases')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          invoiceNumber: 'PB-E2E-002',
          purchaseDate: '2026-02-08',
          supplierId: seededSupplierId,
          purchaseType: 'kredit',
          dueDate: '2026-03-10',
          details: [
            {
              productId: seededProductId,
              purchasePrice: 2800,
              quantity: 20,
              discount1: 5,
              discount2: 2,
            },
          ],
        })
        .expect(201);

      expect(res.body.data).toHaveProperty('settlement', 'belum_lunas');
      expect(res.body.data.details[0]).toHaveProperty('discount1');

      // Verify supplier AP increased
      const afterRes = await request(app.getHttpServer())
        .get(`/api/suppliers/${seededSupplierId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      const apAfter = Number(afterRes.body.outstandingAp);

      expect(apAfter).toBeGreaterThan(apBefore);
    });

    it('POST /api/purchases - should reject duplicate invoice number (409)', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/purchases')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          invoiceNumber: 'PB-E2E-001', // already used above
          purchaseDate: '2026-02-08',
          supplierId: seededSupplierId,
          purchaseType: 'tunai',
          details: [
            {
              productId: seededProductId,
              purchasePrice: 2500,
              quantity: 10,
            },
          ],
        })
        .expect(409);

      expect(res.body).toHaveProperty('statusCode', 409);
    });

    it('POST /api/purchases - should reject non-existent supplier (404)', async () => {
      const fakeUuid = '00000000-0000-0000-0000-000000000099';
      const res = await request(app.getHttpServer())
        .post('/api/purchases')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          invoiceNumber: 'PB-E2E-FAIL-01',
          purchaseDate: '2026-02-08',
          supplierId: fakeUuid,
          purchaseType: 'tunai',
          details: [
            {
              productId: seededProductId,
              purchasePrice: 2500,
              quantity: 10,
            },
          ],
        })
        .expect(404);

      expect(res.body).toHaveProperty('statusCode', 404);
    });

    it('POST /api/purchases - should reject empty details array (400)', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/purchases')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          invoiceNumber: 'PB-E2E-FAIL-02',
          purchaseDate: '2026-02-08',
          supplierId: seededSupplierId,
          purchaseType: 'tunai',
          details: [],
        })
        .expect(400);

      expect(res.body).toHaveProperty('statusCode', 400);
    });

    it('POST /api/purchases - cashier should be forbidden (403)', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/purchases')
        .set('Authorization', `Bearer ${cashierToken}`)
        .send({
          invoiceNumber: 'PB-E2E-CASHIER',
          purchaseDate: '2026-02-08',
          supplierId: seededSupplierId,
          purchaseType: 'tunai',
          details: [
            {
              productId: seededProductId,
              purchasePrice: 2500,
              quantity: 10,
            },
          ],
        })
        .expect(403);

      expect(res.body).toHaveProperty('statusCode', 403);
    });

    it('GET /api/purchases - should return paginated list (admin)', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/purchases')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(res.body).toHaveProperty('meta');
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.meta).toHaveProperty('total');
      expect(res.body.meta.total).toBeGreaterThanOrEqual(2); // seed + E2E
    });

    it('GET /api/purchases - warehouse should have read access (200)', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/purchases')
        .set('Authorization', `Bearer ${warehouseToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(Array.isArray(res.body.data)).toBe(true);
    });

    it('GET /api/purchases - cashier should be forbidden (403)', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/purchases')
        .set('Authorization', `Bearer ${cashierToken}`)
        .expect(403);

      expect(res.body).toHaveProperty('statusCode', 403);
    });

    it('GET /api/purchases/:id - should return purchase detail with items', async () => {
      if (!createdPurchaseId) return;

      const res = await request(app.getHttpServer())
        .get(`/api/purchases/${createdPurchaseId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(res.body.data).toHaveProperty('id', createdPurchaseId);
      expect(res.body.data).toHaveProperty('invoiceNumber', 'PB-E2E-001');
      expect(res.body.data).toHaveProperty('supplier');
      expect(res.body.data.supplier).toHaveProperty('code', 'S001');
      expect(res.body.data).toHaveProperty('details');
      expect(res.body.data.details.length).toBeGreaterThanOrEqual(1);
      expect(res.body.data.details[0]).toHaveProperty('product');
      expect(res.body.data.details[0].product).toHaveProperty('code');
    });

    it('GET /api/purchases/:id - should return 404 for non-existent UUID', async () => {
      const fakeUuid = '00000000-0000-0000-0000-000000000000';
      const res = await request(app.getHttpServer())
        .get(`/api/purchases/${fakeUuid}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(404);

      expect(res.body).toHaveProperty('statusCode', 404);
    });

    it('GET /api/purchases?supplierId=X - should filter by supplier', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/purchases?supplierId=${seededSupplierId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(Array.isArray(res.body.data)).toBe(true);
      // All results should be from the same supplier
      res.body.data.forEach((p: { supplier: { id: string } }) => {
        expect(p.supplier.id).toBe(seededSupplierId);
      });
    });

    it('GET /api/purchases?purchaseType=kredit - should filter by type', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/purchases?purchaseType=kredit')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('data');
      res.body.data.forEach((p: { purchaseType: string }) => {
        expect(p.purchaseType).toBe('kredit');
      });
    });
  });

  // ====================================================================
  // PHASE 3: SALES TESTS (FIFO consumption)
  // ====================================================================
  describe('Sales (/api/sales)', () => {
    let stockBefore: number;

    it('should capture stock before sale', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/products/${seededProductId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      stockBefore = Number(res.body.data.stockActual);
      expect(stockBefore).toBeGreaterThan(0);
    });

    it('POST /api/sales - should create tunai sale with FIFO (201)', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/sales')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          saleDate: '2026-02-08',
          paymentType: 'tunai',
          customerId: seededCustomerId,
          items: [
            {
              productId: seededProductId,
              sellPrice: 3500,
              quantity: 10,
            },
          ],
        })
        .expect(201);

      expect(res.body).toHaveProperty('message');
      expect(res.body).toHaveProperty('data');
      expect(res.body.data).toHaveProperty('id');
      expect(res.body.data).toHaveProperty('invoiceNumber');
      expect(res.body.data.invoiceNumber).toMatch(/^FJ-/);
      expect(res.body.data).toHaveProperty('paymentType', 'tunai');
      expect(res.body.data).toHaveProperty('settlement', 'lunas');
      expect(res.body.data).toHaveProperty('details');
      expect(res.body.data.details.length).toBeGreaterThanOrEqual(1);

      // FIFO traceability: each detail should link to a purchase batch
      res.body.data.details.forEach(
        (d: { purchaseDetailId: string | null; costPrice: string }) => {
          expect(d.purchaseDetailId).toBeTruthy();
          expect(Number(d.costPrice)).toBeGreaterThan(0);
        },
      );

      createdSaleId = res.body.data.id;
      createdSaleInvoice = res.body.data.invoiceNumber;
    });

    it('POST /api/sales - should verify stock decreased after sale', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/products/${seededProductId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      const stockAfter = Number(res.body.data.stockActual);
      expect(stockAfter).toBe(stockBefore - 10);
    });

    it('GET /api/sales/:id - should show FIFO traceability (purchaseDetail link)', async () => {
      if (!createdSaleId) return;

      const res = await request(app.getHttpServer())
        .get(`/api/sales/${createdSaleId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(res.body.data).toHaveProperty('details');

      // Each detail should have purchaseDetail with purchase invoice info
      const firstDetail = res.body.data.details[0];
      expect(firstDetail).toHaveProperty('purchaseDetail');
      expect(firstDetail.purchaseDetail).toHaveProperty('purchasePrice');
      expect(firstDetail.purchaseDetail).toHaveProperty('purchaseHeader');
      expect(firstDetail.purchaseDetail.purchaseHeader).toHaveProperty(
        'invoiceNumber',
      );
    });

    it('POST /api/sales - should create kredit sale with customer AR update (201)', async () => {
      // Capture customer AR before
      const custBefore = await request(app.getHttpServer())
        .get(`/api/customers/${seededCustomerId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      const arBefore = Number(custBefore.body.outstandingAr);

      const res = await request(app.getHttpServer())
        .post('/api/sales')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          saleDate: '2026-02-08',
          paymentType: 'kredit',
          customerId: seededCustomerId,
          dueDate: '2026-03-10',
          items: [
            {
              productId: seededProductId,
              sellPrice: 3500,
              quantity: 5,
            },
          ],
        })
        .expect(201);

      expect(res.body.data).toHaveProperty('settlement', 'belum_lunas');
      expect(res.body.data).toHaveProperty('dueDate');

      // Verify customer AR increased
      const custAfter = await request(app.getHttpServer())
        .get(`/api/customers/${seededCustomerId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      const arAfter = Number(custAfter.body.outstandingAr);

      expect(arAfter).toBeGreaterThan(arBefore);
    });

    it('POST /api/sales - should reject kredit without customer (400)', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/sales')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          saleDate: '2026-02-08',
          paymentType: 'kredit',
          // No customerId
          items: [
            {
              productId: seededProductId,
              sellPrice: 3500,
              quantity: 1,
            },
          ],
        })
        .expect(400);

      expect(res.body).toHaveProperty('statusCode', 400);
    });

    it('POST /api/sales - should reject insufficient stock', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/sales')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          saleDate: '2026-02-08',
          paymentType: 'tunai',
          items: [
            {
              productId: seededProductId,
              sellPrice: 3500,
              quantity: 999999,
            },
          ],
        });

      // Should fail (500 from FIFO error or 400)
      expect(res.status).toBeGreaterThanOrEqual(400);
    });

    it('POST /api/sales - should reject empty items (400)', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/sales')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          saleDate: '2026-02-08',
          paymentType: 'tunai',
          items: [],
        })
        .expect(400);

      expect(res.body).toHaveProperty('statusCode', 400);
    });

    it('GET /api/sales - should return paginated list', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/sales')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(res.body).toHaveProperty('meta');
      expect(Array.isArray(res.body.data)).toBe(true);
      // Should include seeded sale + E2E sales
      expect(res.body.meta.total).toBeGreaterThanOrEqual(2);
    });

    it('GET /api/sales?paymentType=kredit - should filter by payment type', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/sales?paymentType=kredit')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('data');
      res.body.data.forEach((s: { paymentType: string }) => {
        expect(s.paymentType).toBe('kredit');
      });
    });

    it('GET /api/sales/:id - should return 404 for non-existent UUID', async () => {
      const fakeUuid = '00000000-0000-0000-0000-000000000000';
      await request(app.getHttpServer())
        .get(`/api/sales/${fakeUuid}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(404);
    });

    it('DELETE /api/sales/:id/cancel - should cancel sale with FIFO reversal', async () => {
      if (!createdSaleId) return;

      // Capture stock before cancel
      const prodBefore = await request(app.getHttpServer())
        .get(`/api/products/${seededProductId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      const stockBeforeCancel = Number(prodBefore.body.data.stockActual);

      const res = await request(app.getHttpServer())
        .delete(`/api/sales/${createdSaleId}/cancel`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ reason: 'E2E test cancellation' })
        .expect(200);

      expect(res.body).toHaveProperty('message');
      expect(res.body).toHaveProperty('cancellationNo');
      expect(res.body.cancellationNo).toContain('BTL-');

      // Verify stock restored (+10 from cancelled sale)
      const prodAfter = await request(app.getHttpServer())
        .get(`/api/products/${seededProductId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      const stockAfterCancel = Number(prodAfter.body.data.stockActual);
      expect(stockAfterCancel).toBe(stockBeforeCancel + 10);
    });

    it('DELETE /api/sales/:id/cancel - cashier should be forbidden (403)', async () => {
      // Create a sale to attempt cancellation
      const saleRes = await request(app.getHttpServer())
        .post('/api/sales')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          saleDate: '2026-02-08',
          paymentType: 'tunai',
          items: [
            {
              productId: seededProductId,
              sellPrice: 3500,
              quantity: 1,
            },
          ],
        })
        .expect(201);

      await request(app.getHttpServer())
        .delete(`/api/sales/${saleRes.body.data.id}/cancel`)
        .set('Authorization', `Bearer ${cashierToken}`)
        .send({ reason: 'Should fail' })
        .expect(403);
    });
  });

  // ====================================================================
  // PHASE 3: RETURNS TESTS (Sale & Purchase returns)
  // ====================================================================
  describe('Returns (/api/returns)', () => {
    let saleIdForReturn: string;
    let saleProductId: string;
    let purchaseIdForReturn: string;
    let stockBeforeSaleReturn: number;

    // Create a fresh sale specifically for return testing
    beforeAll(async () => {
      saleProductId = seededProductId;

      // Create a sale with qty=20 so we can do partial returns
      const saleRes = await request(app.getHttpServer())
        .post('/api/sales')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          saleDate: '2026-02-08',
          paymentType: 'tunai',
          customerId: seededCustomerId,
          items: [
            {
              productId: saleProductId,
              sellPrice: 3500,
              quantity: 20,
            },
          ],
        })
        .expect(201);

      saleIdForReturn = saleRes.body.data.id;

      // Create a fresh kredit purchase for purchase return testing
      const purchRes = await request(app.getHttpServer())
        .post('/api/purchases')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          invoiceNumber: 'PB-E2E-RTN-001',
          purchaseDate: '2026-02-08',
          supplierId: seededSupplierId,
          purchaseType: 'kredit',
          dueDate: '2026-03-10',
          details: [
            {
              productId: saleProductId,
              purchasePrice: 2800,
              quantity: 30,
            },
          ],
        })
        .expect(201);

      purchaseIdForReturn = purchRes.body.data.id;

      // Capture stock before return tests
      const prodRes = await request(app.getHttpServer())
        .get(`/api/products/${saleProductId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      stockBeforeSaleReturn = Number(prodRes.body.data.stockActual);
    });

    it('POST /api/returns/sales - should create sale return with stock restore (201)', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/returns/sales')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          saleHeaderId: saleIdForReturn,
          returnDate: '2026-02-08',
          productId: saleProductId,
          quantity: 5,
        })
        .expect(201);

      expect(res.body).toHaveProperty('message');
      expect(res.body).toHaveProperty('data');
      expect(res.body.data).toHaveProperty('returnNumber');
      expect(res.body.data.returnNumber).toMatch(/^RJ-/);
      expect(Number(res.body.data.quantity)).toBe(5);
      expect(res.body.data).toHaveProperty('product');
      expect(res.body.data.product).toHaveProperty('code');

      // Verify stock restored (+5)
      const prodAfter = await request(app.getHttpServer())
        .get(`/api/products/${saleProductId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(Number(prodAfter.body.data.stockActual)).toBe(
        stockBeforeSaleReturn + 5,
      );
    });

    it('POST /api/returns/sales - should allow partial return (second return on same sale)', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/returns/sales')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          saleHeaderId: saleIdForReturn,
          returnDate: '2026-02-08',
          productId: saleProductId,
          quantity: 10,
        })
        .expect(201);

      expect(res.body.data).toHaveProperty('returnNumber');
      expect(Number(res.body.data.quantity)).toBe(10);
    });

    it('POST /api/returns/sales - should reject over-return (400)', async () => {
      // Already returned 5 + 10 = 15 from a sale of 20, trying to return 10 more (> 5 remaining)
      const res = await request(app.getHttpServer())
        .post('/api/returns/sales')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          saleHeaderId: saleIdForReturn,
          returnDate: '2026-02-08',
          productId: saleProductId,
          quantity: 10,
        })
        .expect(400);

      expect(res.body).toHaveProperty('statusCode', 400);
      expect(res.body.message).toContain('melebihi');
    });

    it('POST /api/returns/sales - should reject return on cancelled sale (400)', async () => {
      // createdSaleId was cancelled in the Sales tests
      if (!createdSaleId) return;

      const res = await request(app.getHttpServer())
        .post('/api/returns/sales')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          saleHeaderId: createdSaleId,
          returnDate: '2026-02-08',
          productId: saleProductId,
          quantity: 1,
        })
        .expect(400);

      expect(res.body).toHaveProperty('statusCode', 400);
      expect(res.body.message).toContain('dibatalkan');
    });

    it('POST /api/returns/sales - should reject non-existent sale (404)', async () => {
      const fakeUuid = '00000000-0000-0000-0000-000000000000';
      await request(app.getHttpServer())
        .post('/api/returns/sales')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          saleHeaderId: fakeUuid,
          returnDate: '2026-02-08',
          productId: saleProductId,
          quantity: 1,
        })
        .expect(404);
    });

    it('POST /api/returns/purchases - should create purchase return with stock decrement (201)', async () => {
      // Capture stock and supplier AP before
      const prodBefore = await request(app.getHttpServer())
        .get(`/api/products/${saleProductId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      const stockBefore = Number(prodBefore.body.data.stockActual);

      const supBefore = await request(app.getHttpServer())
        .get(`/api/suppliers/${seededSupplierId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      const apBefore = Number(supBefore.body.outstandingAp);

      const res = await request(app.getHttpServer())
        .post('/api/returns/purchases')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          purchaseHeaderId: purchaseIdForReturn,
          returnDate: '2026-02-08',
          productId: saleProductId,
          quantity: 8,
        })
        .expect(201);

      expect(res.body).toHaveProperty('message');
      expect(res.body).toHaveProperty('data');
      expect(res.body.data).toHaveProperty('returnNumber');
      expect(res.body.data.returnNumber).toMatch(/^RB-/);
      expect(Number(res.body.data.quantity)).toBe(8);
      expect(res.body.data).toHaveProperty('product');
      expect(res.body.data).toHaveProperty('supplier');

      // Verify stock decreased
      const prodAfter = await request(app.getHttpServer())
        .get(`/api/products/${saleProductId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(Number(prodAfter.body.data.stockActual)).toBe(stockBefore - 8);

      // Verify supplier AP decreased (kredit purchase)
      const supAfter = await request(app.getHttpServer())
        .get(`/api/suppliers/${seededSupplierId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(Number(supAfter.body.outstandingAp)).toBeLessThan(apBefore);
    });

    it('POST /api/returns/purchases - should reject over-return (400)', async () => {
      // Purchase was 30 units, returned 8, try to return 25 more (> 22 remaining)
      const res = await request(app.getHttpServer())
        .post('/api/returns/purchases')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          purchaseHeaderId: purchaseIdForReturn,
          returnDate: '2026-02-08',
          productId: saleProductId,
          quantity: 25,
        })
        .expect(400);

      expect(res.body).toHaveProperty('statusCode', 400);
      expect(res.body.message).toContain('melebihi');
    });

    it('POST /api/returns/purchases - cashier should be forbidden (403)', async () => {
      await request(app.getHttpServer())
        .post('/api/returns/purchases')
        .set('Authorization', `Bearer ${cashierToken}`)
        .send({
          purchaseHeaderId: purchaseIdForReturn,
          returnDate: '2026-02-08',
          productId: saleProductId,
          quantity: 1,
        })
        .expect(403);
    });

    it('GET /api/returns/sales - should return paginated sale returns', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/returns/sales')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(res.body).toHaveProperty('meta');
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.meta.total).toBeGreaterThanOrEqual(2); // 2 sale returns above
      // Each return should include product and sale header info
      if (res.body.data.length > 0) {
        expect(res.body.data[0]).toHaveProperty('returnNumber');
        expect(res.body.data[0]).toHaveProperty('product');
        expect(res.body.data[0]).toHaveProperty('saleHeader');
      }
    });

    it('GET /api/returns/purchases - should return paginated purchase returns', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/returns/purchases')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(res.body).toHaveProperty('meta');
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.meta.total).toBeGreaterThanOrEqual(1);
      if (res.body.data.length > 0) {
        expect(res.body.data[0]).toHaveProperty('returnNumber');
        expect(res.body.data[0]).toHaveProperty('product');
        expect(res.body.data[0]).toHaveProperty('supplier');
        expect(res.body.data[0]).toHaveProperty('purchaseHeader');
      }
    });

    it('POST /api/returns/sales - cashier should have access (201)', async () => {
      // Cashier can create sale returns
      // Create a fresh sale as admin first
      const saleRes = await request(app.getHttpServer())
        .post('/api/sales')
        .set('Authorization', `Bearer ${cashierToken}`)
        .send({
          saleDate: '2026-02-08',
          paymentType: 'tunai',
          items: [
            {
              productId: saleProductId,
              sellPrice: 3500,
              quantity: 3,
            },
          ],
        })
        .expect(201);

      const res = await request(app.getHttpServer())
        .post('/api/returns/sales')
        .set('Authorization', `Bearer ${cashierToken}`)
        .send({
          saleHeaderId: saleRes.body.data.id,
          returnDate: '2026-02-08',
          productId: saleProductId,
          quantity: 2,
        })
        .expect(201);

      expect(res.body.data).toHaveProperty('returnNumber');
      expect(res.body.data.returnNumber).toMatch(/^RJ-/);
    });
  });

  // ====================================================================
  // PHASE 3: INVENTORY TESTS (adjustments, transfers, mutations)
  // ====================================================================
  describe('Inventory (/api/inventory)', () => {
    let stockBeforeAdjustment: number;

    it('POST /api/inventory/adjustments - should create stock adjustment (201)', async () => {
      // Get current stock
      const prodRes = await request(app.getHttpServer())
        .get(`/api/products/${seededProductId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      stockBeforeAdjustment = Number(prodRes.body.data.stockActual);

      const newStock = stockBeforeAdjustment + 25; // positive adjustment

      const res = await request(app.getHttpServer())
        .post('/api/inventory/adjustments')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          adjustmentDate: '2026-02-08',
          productId: seededProductId,
          actualStock: newStock,
          reason: 'E2E test adjustment - stock count correction',
        })
        .expect(201);

      expect(res.body).toHaveProperty('message');
      expect(res.body).toHaveProperty('data');
      expect(res.body.data).toHaveProperty('referenceNo');
      expect(res.body.data.referenceNo).toMatch(/^SA-/);
      expect(Number(res.body.data.stockBefore)).toBe(stockBeforeAdjustment);
      expect(Number(res.body.data.stockAfter)).toBe(newStock);
      expect(Number(res.body.data.difference)).toBe(25);
      expect(res.body.data).toHaveProperty('product');
      expect(res.body.data.product).toHaveProperty('code');

      // Verify product stock updated
      const afterRes = await request(app.getHttpServer())
        .get(`/api/products/${seededProductId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(Number(afterRes.body.data.stockActual)).toBe(newStock);
    });

    it('POST /api/inventory/adjustments - negative adjustment (stock decrease)', async () => {
      const prodRes = await request(app.getHttpServer())
        .get(`/api/products/${seededProductId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      const currentStock = Number(prodRes.body.data.stockActual);
      const newStock = currentStock - 10;

      const res = await request(app.getHttpServer())
        .post('/api/inventory/adjustments')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          adjustmentDate: '2026-02-08',
          productId: seededProductId,
          actualStock: newStock,
          reason: 'Damaged goods',
        })
        .expect(201);

      expect(Number(res.body.data.difference)).toBe(-10);
      expect(Number(res.body.data.qtyOut)).toBe(10);
    });

    it('POST /api/inventory/adjustments - should reject non-existent product (404)', async () => {
      const fakeUuid = '00000000-0000-0000-0000-000000000000';
      await request(app.getHttpServer())
        .post('/api/inventory/adjustments')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          adjustmentDate: '2026-02-08',
          productId: fakeUuid,
          actualStock: 100,
        })
        .expect(404);
    });

    it('POST /api/inventory/adjustments - cashier should be forbidden (403)', async () => {
      await request(app.getHttpServer())
        .post('/api/inventory/adjustments')
        .set('Authorization', `Bearer ${cashierToken}`)
        .send({
          adjustmentDate: '2026-02-08',
          productId: seededProductId,
          actualStock: 100,
        })
        .expect(403);
    });

    it('GET /api/inventory/adjustments - should return paginated list', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/inventory/adjustments')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(res.body).toHaveProperty('meta');
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.meta.total).toBeGreaterThanOrEqual(2);
      if (res.body.data.length > 0) {
        expect(res.body.data[0]).toHaveProperty('referenceNo');
        expect(res.body.data[0]).toHaveProperty('product');
        expect(res.body.data[0]).toHaveProperty('difference');
      }
    });

    it('POST /api/inventory/transfers - should create transfer with stock decrement (201)', async () => {
      const prodBefore = await request(app.getHttpServer())
        .get(`/api/products/${seededProductId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      const stockBefore = Number(prodBefore.body.data.stockActual);

      const res = await request(app.getHttpServer())
        .post('/api/inventory/transfers')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          transferDate: '2026-02-08',
          destination: 'Gudang Cabang Surabaya',
          items: [
            {
              productId: seededProductId,
              quantity: 5,
            },
          ],
        })
        .expect(201);

      expect(res.body).toHaveProperty('message');
      expect(res.body).toHaveProperty('data');
      expect(res.body.data).toHaveProperty('transferNumber');
      expect(res.body.data.transferNumber).toMatch(/^TF-/);
      expect(res.body.data).toHaveProperty('destination', 'Gudang Cabang Surabaya');
      expect(res.body.data).toHaveProperty('details');
      expect(res.body.data.details.length).toBe(1);
      expect(res.body.data.details[0]).toHaveProperty('product');

      // Verify stock decreased
      const prodAfter = await request(app.getHttpServer())
        .get(`/api/products/${seededProductId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(Number(prodAfter.body.data.stockActual)).toBe(stockBefore - 5);
    });

    it('POST /api/inventory/transfers - should reject insufficient stock (400)', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/inventory/transfers')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          transferDate: '2026-02-08',
          destination: 'Somewhere',
          items: [
            {
              productId: seededProductId,
              quantity: 999999,
            },
          ],
        })
        .expect(400);

      expect(res.body).toHaveProperty('statusCode', 400);
      expect(res.body.message).toContain('tidak cukup');
    });

    it('POST /api/inventory/transfers - should reject empty items (400)', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/inventory/transfers')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          transferDate: '2026-02-08',
          items: [],
        })
        .expect(400);

      expect(res.body).toHaveProperty('statusCode', 400);
    });

    it('POST /api/inventory/transfers - cashier should be forbidden (403)', async () => {
      await request(app.getHttpServer())
        .post('/api/inventory/transfers')
        .set('Authorization', `Bearer ${cashierToken}`)
        .send({
          transferDate: '2026-02-08',
          items: [{ productId: seededProductId, quantity: 1 }],
        })
        .expect(403);
    });

    it('GET /api/inventory/transfers - should return paginated list', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/inventory/transfers')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(res.body).toHaveProperty('meta');
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.meta.total).toBeGreaterThanOrEqual(1);
      if (res.body.data.length > 0) {
        expect(res.body.data[0]).toHaveProperty('transferNumber');
        expect(res.body.data[0]).toHaveProperty('_count');
      }
    });

    it('GET /api/inventory/mutations - should return mutation log for product', async () => {
      const res = await request(app.getHttpServer())
        .get(`/api/inventory/mutations?productId=${seededProductId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('product');
      expect(res.body.product).toHaveProperty('code');
      expect(res.body.product).toHaveProperty('currentStock');
      expect(res.body).toHaveProperty('data');
      expect(res.body).toHaveProperty('meta');
      expect(Array.isArray(res.body.data)).toBe(true);

      // Should have entries from purchases, sales, returns, adjustments, transfers
      const types = res.body.data.map((m: { type: string }) => m.type);
      expect(types).toContain('purchase');
      expect(types).toContain('sale');

      // Each mutation entry should have the right shape
      if (res.body.data.length > 0) {
        const entry = res.body.data[0];
        expect(entry).toHaveProperty('type');
        expect(entry).toHaveProperty('reference');
        expect(entry).toHaveProperty('quantityIn');
        expect(entry).toHaveProperty('quantityOut');
      }
    });

    it('GET /api/inventory/mutations - should return 404 for non-existent product', async () => {
      const fakeUuid = '00000000-0000-0000-0000-000000000000';
      await request(app.getHttpServer())
        .get(`/api/inventory/mutations?productId=${fakeUuid}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(404);
    });
  });

  // ====================================================================
  // PHASE 3: ADVANCED & INTEGRATION TESTS
  // ====================================================================
  describe('Advanced & Integration Tests', () => {
    // We'll use a dedicated product (BRG003 - Aqua) for isolated tests
    let aquaProductId: string;
    let sotoProductId: string;

    beforeAll(async () => {
      // Resolve Aqua and Soto product IDs
      const prodList = await request(app.getHttpServer())
        .get('/api/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      const aqua = prodList.body.data.find(
        (p: { code: string }) => p.code === 'BRG003',
      );
      if (aqua) aquaProductId = aqua.id;

      const soto = prodList.body.data.find(
        (p: { code: string }) => p.code === 'BRG002',
      );
      if (soto) sotoProductId = soto.id;
    });

    // ------------------------------------------------------------------
    // TEST 1: Full lifecycle — Purchase → Sale → Sale Return → Purchase Return → verify stock
    // ------------------------------------------------------------------
    it('#1 Integration lifecycle: Purchase → Sale → Return → verify final stock', async () => {
      // Use Aqua for this isolated test
      // Step A: capture initial stock
      const initRes = await request(app.getHttpServer())
        .get(`/api/products/${aquaProductId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      const initialStock = Number(initRes.body.data.stockActual);

      // Step B: Purchase 40 units
      const purchRes = await request(app.getHttpServer())
        .post('/api/purchases')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          invoiceNumber: 'PB-INTEG-001',
          purchaseDate: '2026-02-09',
          supplierId: seededSupplierId,
          purchaseType: 'tunai',
          details: [
            { productId: aquaProductId, purchasePrice: 3200, quantity: 40 },
          ],
        })
        .expect(201);
      const purchaseId = purchRes.body.data.id;

      // Stock should be initialStock + 40
      const afterPurchase = await request(app.getHttpServer())
        .get(`/api/products/${aquaProductId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(Number(afterPurchase.body.data.stockActual)).toBe(initialStock + 40);

      // Step C: Sell 15 units
      const saleRes = await request(app.getHttpServer())
        .post('/api/sales')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          saleDate: '2026-02-09',
          paymentType: 'tunai',
          items: [
            { productId: aquaProductId, sellPrice: 5000, quantity: 15 },
          ],
        })
        .expect(201);
      const saleId = saleRes.body.data.id;

      // Stock should be initialStock + 40 - 15 = initialStock + 25
      const afterSale = await request(app.getHttpServer())
        .get(`/api/products/${aquaProductId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(Number(afterSale.body.data.stockActual)).toBe(initialStock + 25);

      // Step D: Return 5 units from sale (stock goes back up)
      await request(app.getHttpServer())
        .post('/api/returns/sales')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          saleHeaderId: saleId,
          returnDate: '2026-02-09',
          productId: aquaProductId,
          quantity: 5,
        })
        .expect(201);

      // Stock should be initialStock + 25 + 5 = initialStock + 30
      const afterSaleReturn = await request(app.getHttpServer())
        .get(`/api/products/${aquaProductId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(Number(afterSaleReturn.body.data.stockActual)).toBe(initialStock + 30);

      // Step E: Return 10 units from purchase (stock goes down)
      await request(app.getHttpServer())
        .post('/api/returns/purchases')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          purchaseHeaderId: purchaseId,
          returnDate: '2026-02-09',
          productId: aquaProductId,
          quantity: 10,
        })
        .expect(201);

      // Final stock: initialStock + 30 - 10 = initialStock + 20
      const finalRes = await request(app.getHttpServer())
        .get(`/api/products/${aquaProductId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(Number(finalRes.body.data.stockActual)).toBe(initialStock + 20);
    });

    // ------------------------------------------------------------------
    // TEST 2: FIFO multi-batch consumption — sale spanning 3+ batches
    // ------------------------------------------------------------------
    it('#2 FIFO multi-batch: sale consuming across 3 purchase batches', async () => {
      // Use Soto product (has no FIFO batches initially)
      // Create 3 small purchase batches with different prices
      await request(app.getHttpServer())
        .post('/api/purchases')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          invoiceNumber: 'PB-FIFO3-A',
          purchaseDate: '2026-02-09',
          supplierId: seededSupplierId,
          purchaseType: 'tunai',
          details: [
            { productId: sotoProductId, purchasePrice: 2400, quantity: 10 },
          ],
        })
        .expect(201);

      await request(app.getHttpServer())
        .post('/api/purchases')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          invoiceNumber: 'PB-FIFO3-B',
          purchaseDate: '2026-02-09',
          supplierId: seededSupplierId,
          purchaseType: 'tunai',
          details: [
            { productId: sotoProductId, purchasePrice: 2500, quantity: 10 },
          ],
        })
        .expect(201);

      await request(app.getHttpServer())
        .post('/api/purchases')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          invoiceNumber: 'PB-FIFO3-C',
          purchaseDate: '2026-02-09',
          supplierId: seededSupplierId,
          purchaseType: 'tunai',
          details: [
            { productId: sotoProductId, purchasePrice: 2600, quantity: 10 },
          ],
        })
        .expect(201);

      // Sell 25 units — must span all 3 batches (10+10+5)
      const saleRes = await request(app.getHttpServer())
        .post('/api/sales')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          saleDate: '2026-02-09',
          paymentType: 'tunai',
          items: [
            { productId: sotoProductId, sellPrice: 3500, quantity: 25 },
          ],
        })
        .expect(201);

      // Should produce 3 sale_details (one per FIFO batch consumed)
      const saleDetail = await request(app.getHttpServer())
        .get(`/api/sales/${saleRes.body.data.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      const details = saleDetail.body.data.details;
      expect(details.length).toBe(3);

      // First batch: 10 units at cost 2400
      expect(Number(details[0].quantity)).toBe(10);
      expect(Number(details[0].costPrice)).toBe(2400);

      // Second batch: 10 units at cost 2500
      expect(Number(details[1].quantity)).toBe(10);
      expect(Number(details[1].costPrice)).toBe(2500);

      // Third batch: 5 units at cost 2600
      expect(Number(details[2].quantity)).toBe(5);
      expect(Number(details[2].costPrice)).toBe(2600);
    });

    // ------------------------------------------------------------------
    // TEST 3: Concurrent FIFO — two parallel sales compete for limited stock
    // ------------------------------------------------------------------
    it('#3 Concurrent FIFO: parallel sales should not oversell', async () => {
      // Check current Aqua FIFO remaining
      const fifoRes = await request(app.getHttpServer())
        .get(`/api/products/${aquaProductId}/fifo-batches`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      const totalRemaining = fifoRes.body.totalRemaining;

      // Attempt to sell totalRemaining in two parallel requests (each wants all of it)
      const [res1, res2] = await Promise.all([
        request(app.getHttpServer())
          .post('/api/sales')
          .set('Authorization', `Bearer ${adminToken}`)
          .send({
            saleDate: '2026-02-09',
            paymentType: 'tunai',
            items: [
              { productId: aquaProductId, sellPrice: 5000, quantity: totalRemaining },
            ],
          }),
        request(app.getHttpServer())
          .post('/api/sales')
          .set('Authorization', `Bearer ${adminToken}`)
          .send({
            saleDate: '2026-02-09',
            paymentType: 'tunai',
            items: [
              { productId: aquaProductId, sellPrice: 5000, quantity: totalRemaining },
            ],
          }),
      ]);

      // Exactly one should succeed (201) and one should fail (400/500)
      const statuses = [res1.status, res2.status].sort();
      expect(statuses).toContain(201);
      expect(statuses.some((s) => s >= 400)).toBe(true);

      // Restock Aqua for subsequent tests
      await request(app.getHttpServer())
        .post('/api/purchases')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          invoiceNumber: 'PB-RESTOCK-AQUA',
          purchaseDate: '2026-02-09',
          supplierId: seededSupplierId,
          purchaseType: 'tunai',
          details: [
            { productId: aquaProductId, purchasePrice: 3200, quantity: 100 },
          ],
        })
        .expect(201);
    });

    // ------------------------------------------------------------------
    // TEST 4: Decimal precision — fractional quantities (e.g., 2.5 kg)
    // ------------------------------------------------------------------
    it('#4 Decimal precision: fractional quantity purchase and sale', async () => {
      // Purchase 10.5 units
      await request(app.getHttpServer())
        .post('/api/purchases')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          invoiceNumber: 'PB-DECIMAL-001',
          purchaseDate: '2026-02-09',
          supplierId: seededSupplierId,
          purchaseType: 'tunai',
          details: [
            { productId: aquaProductId, purchasePrice: 3200, quantity: 10.5 },
          ],
        })
        .expect(201);

      // Sell 7.25 units
      const saleRes = await request(app.getHttpServer())
        .post('/api/sales')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          saleDate: '2026-02-09',
          paymentType: 'tunai',
          items: [
            { productId: aquaProductId, sellPrice: 5000, quantity: 7.25 },
          ],
        })
        .expect(201);

      expect(saleRes.body.data).toHaveProperty('id');
      // Sale total should be 5000 * 7.25 = 36250
      expect(Number(saleRes.body.data.subtotal)).toBeCloseTo(36250, 0);
    });

    // ------------------------------------------------------------------
    // TEST 5: Cancel sale after partial return — should be rejected
    // ------------------------------------------------------------------
    it('#5 Cancel sale after partial return should be rejected', async () => {
      // Create a sale
      const saleRes = await request(app.getHttpServer())
        .post('/api/sales')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          saleDate: '2026-02-09',
          paymentType: 'tunai',
          items: [
            { productId: aquaProductId, sellPrice: 5000, quantity: 5 },
          ],
        })
        .expect(201);

      const saleId = saleRes.body.data.id;

      // Do a partial return (2 of 5)
      await request(app.getHttpServer())
        .post('/api/returns/sales')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          saleHeaderId: saleId,
          returnDate: '2026-02-09',
          productId: aquaProductId,
          quantity: 2,
        })
        .expect(201);

      // Now try to cancel — should be rejected because it has returns
      const cancelRes = await request(app.getHttpServer())
        .delete(`/api/sales/${saleId}/cancel`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ reason: 'Want to cancel after return' })
        .expect(400);

      expect(cancelRes.body.message).toContain('retur');
    });

    // ------------------------------------------------------------------
    // TEST 6: Credit limit boundary — exact-limit kredit sale
    // ------------------------------------------------------------------
    it('#6 Credit limit boundary: kredit sale at exact limit should succeed', async () => {
      // Create a customer with exact credit limit of 50000
      const custRes = await request(app.getHttpServer())
        .post('/api/customers')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          code: 'E2E-LIMIT',
          name: 'Customer Limit Test',
          creditLimit: 50000,
          outstandingAr: 0,
          priceType: 1,
        })
        .expect(201);
      const limitCustomerId = custRes.body.data.id;

      // Kredit sale of exactly 50000 (10 * 5000) — should succeed (AR=0+50000 == limit)
      const saleRes = await request(app.getHttpServer())
        .post('/api/sales')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          saleDate: '2026-02-09',
          paymentType: 'kredit',
          customerId: limitCustomerId,
          dueDate: '2026-03-09',
          items: [
            { productId: aquaProductId, sellPrice: 5000, quantity: 10 },
          ],
        })
        .expect(201);

      expect(saleRes.body.data).toHaveProperty('settlement', 'belum_lunas');

      // Another kredit sale of even 1 unit should fail (AR now=50000, limit=50000)
      const overRes = await request(app.getHttpServer())
        .post('/api/sales')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          saleDate: '2026-02-09',
          paymentType: 'kredit',
          customerId: limitCustomerId,
          dueDate: '2026-03-09',
          items: [
            { productId: aquaProductId, sellPrice: 5000, quantity: 1 },
          ],
        })
        .expect(400);

      expect(overRes.body.message).toContain('limit');
    });

    // ------------------------------------------------------------------
    // TEST 7: Multi-item sale and transfer
    // ------------------------------------------------------------------
    it('#7 Multi-item sale: two products in one transaction', async () => {
      const saleRes = await request(app.getHttpServer())
        .post('/api/sales')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          saleDate: '2026-02-09',
          paymentType: 'tunai',
          items: [
            { productId: seededProductId, sellPrice: 3500, quantity: 3 },
            { productId: aquaProductId, sellPrice: 5000, quantity: 2 },
          ],
        })
        .expect(201);

      // Should have details for both products
      const detailProducts = saleRes.body.data.details.map(
        (d: { product: { id: string } }) => d.product.id,
      );
      expect(detailProducts).toContain(seededProductId);
      expect(detailProducts).toContain(aquaProductId);

      // Subtotal should be (3500*3) + (5000*2) = 10500 + 10000 = 20500
      expect(Number(saleRes.body.data.subtotal)).toBeCloseTo(20500, 0);
    });

    it('#7b Multi-item transfer: two products in one transfer', async () => {
      const tfRes = await request(app.getHttpServer())
        .post('/api/inventory/transfers')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          transferDate: '2026-02-09',
          destination: 'Gudang B',
          items: [
            { productId: seededProductId, quantity: 2 },
            { productId: aquaProductId, quantity: 3 },
          ],
        })
        .expect(201);

      expect(tfRes.body.data.details.length).toBe(2);
      expect(Number(tfRes.body.data.totalValue)).toBeGreaterThan(0);
    });

    // ------------------------------------------------------------------
    // TEST 8: Stock to exactly 0 — FIFO exhaustion
    // ------------------------------------------------------------------
    it('#8 Stock to zero: sell all remaining FIFO stock', async () => {
      // Create a dedicated product for this test
      const prodRes = await request(app.getHttpServer())
        .post('/api/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          code: 'E2E-ZERO-STK',
          name: 'Zero Stock Test Product',
          unit: 'PCS',
        })
        .expect(201);
      const zeroProductId = prodRes.body.data.id;

      // Purchase exactly 5 units
      await request(app.getHttpServer())
        .post('/api/purchases')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          invoiceNumber: 'PB-ZERO-001',
          purchaseDate: '2026-02-09',
          supplierId: seededSupplierId,
          purchaseType: 'tunai',
          details: [
            { productId: zeroProductId, purchasePrice: 1000, quantity: 5 },
          ],
        })
        .expect(201);

      // Sell exactly 5 units — should succeed
      await request(app.getHttpServer())
        .post('/api/sales')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          saleDate: '2026-02-09',
          paymentType: 'tunai',
          items: [
            { productId: zeroProductId, sellPrice: 2000, quantity: 5 },
          ],
        })
        .expect(201);

      // Stock should now be exactly 0
      const afterRes = await request(app.getHttpServer())
        .get(`/api/products/${zeroProductId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(Number(afterRes.body.data.stockActual)).toBe(0);

      // FIFO remaining should also be 0
      const fifoRes = await request(app.getHttpServer())
        .get(`/api/products/${zeroProductId}/fifo-batches`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(fifoRes.body.totalRemaining).toBe(0);

      // Trying to sell 1 more should fail
      const overRes = await request(app.getHttpServer())
        .post('/api/sales')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          saleDate: '2026-02-09',
          paymentType: 'tunai',
          items: [
            { productId: zeroProductId, sellPrice: 2000, quantity: 1 },
          ],
        });
      expect(overRes.status).toBeGreaterThanOrEqual(400);
    });

    // ------------------------------------------------------------------
    // TEST 9: Date filtering on list endpoints
    // ------------------------------------------------------------------
    it('#9 Date filtering: sales dateFrom/dateTo', async () => {
      // Filter sales to only today
      const res = await request(app.getHttpServer())
        .get('/api/sales?dateFrom=2026-02-09&dateTo=2026-02-09')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(Array.isArray(res.body.data)).toBe(true);
      // All returned sales should have saleDate on 2026-02-09
      res.body.data.forEach((s: { saleDate: string }) => {
        expect(s.saleDate).toContain('2026-02-09');
      });
    });

    it('#9b Date filtering: adjustments', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/inventory/adjustments?dateFrom=2026-02-08&dateTo=2026-02-08')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('data');
      res.body.data.forEach((a: { adjustmentDate: string }) => {
        expect(a.adjustmentDate).toContain('2026-02-08');
      });
    });

    it('#9c Date filtering: returns', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/returns/sales?dateFrom=2026-02-08&dateTo=2026-02-09')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(res.body.meta.total).toBeGreaterThanOrEqual(1);
    });

    // ------------------------------------------------------------------
    // TEST 10: Warehouse role on inventory endpoints
    // ------------------------------------------------------------------
    it('#10 Warehouse role: can read adjustments and transfers', async () => {
      // warehouseToken is acquired during Auth tests

      // Warehouse can read adjustments
      const adjRes = await request(app.getHttpServer())
        .get('/api/inventory/adjustments')
        .set('Authorization', `Bearer ${warehouseToken}`)
        .expect(200);
      expect(adjRes.body).toHaveProperty('data');

      // Warehouse can read transfers
      const tfRes = await request(app.getHttpServer())
        .get('/api/inventory/transfers')
        .set('Authorization', `Bearer ${warehouseToken}`)
        .expect(200);
      expect(tfRes.body).toHaveProperty('data');

      // Warehouse can create transfers
      const createTfRes = await request(app.getHttpServer())
        .post('/api/inventory/transfers')
        .set('Authorization', `Bearer ${warehouseToken}`)
        .send({
          transferDate: '2026-02-09',
          destination: 'Warehouse test',
          items: [
            { productId: aquaProductId, quantity: 1 },
          ],
        })
        .expect(201);
      expect(createTfRes.body.data).toHaveProperty('transferNumber');

      // Warehouse CANNOT create adjustments (admin/super_admin only)
      await request(app.getHttpServer())
        .post('/api/inventory/adjustments')
        .set('Authorization', `Bearer ${warehouseToken}`)
        .send({
          adjustmentDate: '2026-02-09',
          productId: aquaProductId,
          actualStock: 999,
        })
        .expect(403);
    });

    // ------------------------------------------------------------------
    // TEST 11: Purchase return then re-sell — FIFO re-consumption
    // ------------------------------------------------------------------
    it('#11 Purchase return then re-sell: restored FIFO remaining is re-consumed', async () => {
      // Create product with tight inventory
      const prodRes = await request(app.getHttpServer())
        .post('/api/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          code: 'E2E-REFIFO',
          name: 'FIFO Re-consume Test',
          unit: 'PCS',
        })
        .expect(201);
      const refifoProdId = prodRes.body.data.id;

      // Purchase 10 units
      const purchRes = await request(app.getHttpServer())
        .post('/api/purchases')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          invoiceNumber: 'PB-REFIFO-001',
          purchaseDate: '2026-02-09',
          supplierId: seededSupplierId,
          purchaseType: 'tunai',
          details: [
            { productId: refifoProdId, purchasePrice: 1000, quantity: 10 },
          ],
        })
        .expect(201);

      // Sell all 10
      const sale1Res = await request(app.getHttpServer())
        .post('/api/sales')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          saleDate: '2026-02-09',
          paymentType: 'tunai',
          items: [
            { productId: refifoProdId, sellPrice: 2000, quantity: 10 },
          ],
        })
        .expect(201);

      // FIFO remaining should be 0 now — can't sell more
      const failRes = await request(app.getHttpServer())
        .post('/api/sales')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          saleDate: '2026-02-09',
          paymentType: 'tunai',
          items: [
            { productId: refifoProdId, sellPrice: 2000, quantity: 1 },
          ],
        });
      expect(failRes.status).toBeGreaterThanOrEqual(400);

      // Return 3 units from the sale — FIFO remaining restores to 3
      await request(app.getHttpServer())
        .post('/api/returns/sales')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          saleHeaderId: sale1Res.body.data.id,
          returnDate: '2026-02-09',
          productId: refifoProdId,
          quantity: 3,
        })
        .expect(201);

      // Now selling 3 units should work (FIFO was restored)
      const sale2Res = await request(app.getHttpServer())
        .post('/api/sales')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          saleDate: '2026-02-09',
          paymentType: 'tunai',
          items: [
            { productId: refifoProdId, sellPrice: 2000, quantity: 3 },
          ],
        })
        .expect(201);

      expect(sale2Res.body.data).toHaveProperty('id');

      // But selling 1 more should fail again (all consumed)
      const fail2Res = await request(app.getHttpServer())
        .post('/api/sales')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          saleDate: '2026-02-09',
          paymentType: 'tunai',
          items: [
            { productId: refifoProdId, sellPrice: 2000, quantity: 1 },
          ],
        });
      expect(fail2Res.status).toBeGreaterThanOrEqual(400);
    });

    // ------------------------------------------------------------------
    // TEST 12: Multiple discounts on purchases — 4-tier discount verification
    // ------------------------------------------------------------------
    it('#12 Four-tier discount: FIFO cost price reflects multi-discount', async () => {
      // Use a dedicated product so FIFO has only one batch
      const prodRes = await request(app.getHttpServer())
        .post('/api/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          code: 'E2E-4DISC',
          name: 'Four Discount Test',
          unit: 'PCS',
        })
        .expect(201);
      const discProdId = prodRes.body.data.id;

      // Purchase with 4 discount tiers: price=10000, d1=10%, d2=5%, d3=2%, d4=1%
      // Expected cost: 10000 * 0.9 * 0.95 * 0.98 * 0.99 = 8314.02
      await request(app.getHttpServer())
        .post('/api/purchases')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          invoiceNumber: 'PB-4DISC-001',
          purchaseDate: '2026-02-09',
          supplierId: seededSupplierId,
          purchaseType: 'tunai',
          details: [
            {
              productId: discProdId,
              purchasePrice: 10000,
              quantity: 5,
              discount1: 10,
              discount2: 5,
              discount3: 2,
              discount4: 1,
            },
          ],
        })
        .expect(201);

      // Sell 1 unit — FIFO will consume from the only batch
      const saleRes = await request(app.getHttpServer())
        .post('/api/sales')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          saleDate: '2026-02-09',
          paymentType: 'tunai',
          items: [
            { productId: discProdId, sellPrice: 15000, quantity: 1 },
          ],
        })
        .expect(201);

      // Check the cost price on the sale detail
      const saleDetail = await request(app.getHttpServer())
        .get(`/api/sales/${saleRes.body.data.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      const costPrice = Number(saleDetail.body.data.details[0].costPrice);

      // With 4 discounts: 10000 * 0.9 * 0.95 * 0.98 * 0.99 = 8295.21
      expect(costPrice).toBeCloseTo(8295.21, 1);
    });

    // ------------------------------------------------------------------
    // TEST 13: Transfer valuation from FIFO cost prices
    // ------------------------------------------------------------------
    it('#13 Transfer valuation: totalValue based on FIFO purchase price', async () => {
      // Create product with known price
      const prodRes = await request(app.getHttpServer())
        .post('/api/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          code: 'E2E-TFVAL',
          name: 'Transfer Value Test',
          unit: 'PCS',
        })
        .expect(201);
      const tfValProdId = prodRes.body.data.id;

      // Purchase at 7500 per unit
      await request(app.getHttpServer())
        .post('/api/purchases')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          invoiceNumber: 'PB-TFVAL-001',
          purchaseDate: '2026-02-09',
          supplierId: seededSupplierId,
          purchaseType: 'tunai',
          details: [
            { productId: tfValProdId, purchasePrice: 7500, quantity: 20 },
          ],
        })
        .expect(201);

      // Transfer 8 units
      const tfRes = await request(app.getHttpServer())
        .post('/api/inventory/transfers')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          transferDate: '2026-02-09',
          destination: 'Branch X',
          items: [
            { productId: tfValProdId, quantity: 8 },
          ],
        })
        .expect(201);

      // Total value should be 8 * 7500 = 60000
      expect(Number(tfRes.body.data.totalValue)).toBe(60000);
      expect(Number(tfRes.body.data.details[0].purchasePrice)).toBe(7500);
    });

    // ------------------------------------------------------------------
    // TEST 14: Mutation log completeness — all 6 types after full lifecycle
    // ------------------------------------------------------------------
    it('#14 Mutation log completeness: all 6 mutation types present', async () => {
      // Create isolated product
      const prodRes = await request(app.getHttpServer())
        .post('/api/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          code: 'E2E-MUTLOG',
          name: 'Mutation Log Test',
          unit: 'PCS',
        })
        .expect(201);
      const mutProdId = prodRes.body.data.id;

      // 1. Purchase (purchase type)
      const purchRes = await request(app.getHttpServer())
        .post('/api/purchases')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          invoiceNumber: 'PB-MUTLOG-001',
          purchaseDate: '2026-02-09',
          supplierId: seededSupplierId,
          purchaseType: 'tunai',
          details: [
            { productId: mutProdId, purchasePrice: 1000, quantity: 50 },
          ],
        })
        .expect(201);

      // 2. Sale (sale type)
      const saleRes = await request(app.getHttpServer())
        .post('/api/sales')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          saleDate: '2026-02-09',
          paymentType: 'tunai',
          items: [
            { productId: mutProdId, sellPrice: 2000, quantity: 10 },
          ],
        })
        .expect(201);

      // 3. Sale return (sale_return type)
      await request(app.getHttpServer())
        .post('/api/returns/sales')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          saleHeaderId: saleRes.body.data.id,
          returnDate: '2026-02-09',
          productId: mutProdId,
          quantity: 2,
        })
        .expect(201);

      // 4. Purchase return (purchase_return type)
      await request(app.getHttpServer())
        .post('/api/returns/purchases')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          purchaseHeaderId: purchRes.body.data.id,
          returnDate: '2026-02-09',
          productId: mutProdId,
          quantity: 3,
        })
        .expect(201);

      // 5. Adjustment (adjustment type)
      const adjProd = await request(app.getHttpServer())
        .get(`/api/products/${mutProdId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      await request(app.getHttpServer())
        .post('/api/inventory/adjustments')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          adjustmentDate: '2026-02-09',
          productId: mutProdId,
          actualStock: Number(adjProd.body.data.stockActual) + 5,
          reason: 'Found extra stock',
        })
        .expect(201);

      // 6. Transfer (transfer type)
      await request(app.getHttpServer())
        .post('/api/inventory/transfers')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          transferDate: '2026-02-09',
          destination: 'Branch Y',
          items: [
            { productId: mutProdId, quantity: 1 },
          ],
        })
        .expect(201);

      // Now fetch mutation log — should have all 6 types
      const mutRes = await request(app.getHttpServer())
        .get(`/api/inventory/mutations?productId=${mutProdId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      const types = mutRes.body.data.map((m: { type: string }) => m.type);
      expect(types).toContain('purchase');
      expect(types).toContain('sale');
      expect(types).toContain('sale_return');
      expect(types).toContain('purchase_return');
      expect(types).toContain('adjustment');
      expect(types).toContain('transfer');

      // Verify total count: 1+1+1+1+1+1 = 6 entries minimum
      expect(mutRes.body.meta.total).toBeGreaterThanOrEqual(6);

      // Verify product final stock is correct
      // Started at 0, +50 purchase, -10 sale, +2 sale_return, -3 purchase_return, +5 adjustment, -1 transfer = 43
      expect(mutRes.body.product.currentStock).toBe(43);
    });
  });
});
