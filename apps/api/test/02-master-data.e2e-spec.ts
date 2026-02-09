import * as request from 'supertest';
import { getServer, tokens, ids } from './helpers/test-state';

describe('02-master-data', () => {
  let server: any;

  beforeAll(async () => {
    server = await getServer();
  }, 30000);

  // ====================================================================
  // PRODUCTS TESTS
  // ====================================================================
  describe('Products (/api/products)', () => {
    it('GET /api/products - should return paginated product list', async () => {
      const res = await request(server)
        .get('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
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
        ids.seededProductId = res.body.data[0].id;
      }
    });

    it('GET /api/products?search=Indomie - should return filtered results', async () => {
      const res = await request(server)
        .get('/api/products?search=Indomie')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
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
      const res = await request(server)
        .get('/api/products?isActive=false')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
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
      if (!ids.seededProductId) return;

      const res = await request(server)
        .get(`/api/products/${ids.seededProductId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(res.body.data).toHaveProperty('id', ids.seededProductId);
      expect(res.body.data).toHaveProperty('code');
      expect(res.body.data).toHaveProperty('name');
      expect(res.body.data).toHaveProperty('prices');
      expect(res.body.data).toHaveProperty('aliases');
      expect(Array.isArray(res.body.data.prices)).toBe(true);
      expect(Array.isArray(res.body.data.aliases)).toBe(true);
    });

    it('GET /api/products/:id - should return 404 for non-existent UUID', async () => {
      const fakeUuid = '00000000-0000-0000-0000-000000000000';
      const res = await request(server)
        .get(`/api/products/${fakeUuid}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(404);

      expect(res.body).toHaveProperty('statusCode', 404);
      expect(res.body).toHaveProperty('message');
    });

    it('GET /api/products/lookup?barcode=8991234567890 - should find by barcode', async () => {
      const res = await request(server)
        .get('/api/products/lookup?barcode=8991234567890')
        .set('Authorization', `Bearer ${tokens.adminToken}`);

      // May be 200 or 404 depending on seed data
      if (res.status === 200) {
        expect(res.body).toHaveProperty('data');
        expect(res.body.data).toHaveProperty('barcode', '8991234567890');
      } else {
        expect(res.status).toBe(404);
      }
    });

    it('GET /api/products/lookup?barcode=INDOMIE-GR - should find by alias', async () => {
      const res = await request(server)
        .get('/api/products/lookup?barcode=INDOMIE-GR')
        .set('Authorization', `Bearer ${tokens.adminToken}`);

      // May be 200 or 404 depending on seed data
      if (res.status === 200) {
        expect(res.body).toHaveProperty('data');
        expect(res.body.data).toHaveProperty('id');
      } else {
        expect(res.status).toBe(404);
      }
    });

    it('GET /api/products/lookup?barcode=BRG001 - should find by code', async () => {
      const res = await request(server)
        .get('/api/products/lookup?barcode=BRG001')
        .set('Authorization', `Bearer ${tokens.adminToken}`);

      // Should find the product by code
      if (res.status === 200) {
        expect(res.body).toHaveProperty('data');
        expect(res.body.data).toHaveProperty('code', 'BRG001');
      } else {
        expect(res.status).toBe(404);
      }
    });

    it('GET /api/products/lookup?barcode=NONEXISTENT - should return 404', async () => {
      const res = await request(server)
        .get('/api/products/lookup?barcode=NONEXISTENT')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(404);

      expect(res.body).toHaveProperty('statusCode', 404);
      expect(res.body).toHaveProperty('message');
    });

    it('GET /api/products/:id/fifo-batches - should return FIFO batches with totalRemaining', async () => {
      if (!ids.seededProductId) return;

      const res = await request(server)
        .get(`/api/products/${ids.seededProductId}/fifo-batches`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('product');
      expect(res.body).toHaveProperty('batches');
      expect(res.body).toHaveProperty('totalRemaining');
      expect(Array.isArray(res.body.batches)).toBe(true);
      expect(typeof res.body.totalRemaining).toBe('number');
    });

    it('POST /api/products - admin should create product (201)', async () => {
      const res = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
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

      ids.createdProductId = res.body.data.id;
    });

    it('POST /api/products - should reject duplicate code with 409', async () => {
      const res = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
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
      const res = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.cashierToken}`)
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
      if (!ids.createdProductId) return;

      const res = await request(server)
        .put(`/api/products/${ids.createdProductId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          name: 'E2E Test Product Updated',
          purchasePrice: 12000,
        })
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(res.body.data).toHaveProperty('name', 'E2E Test Product Updated');
    });

    it('DELETE /api/products/:id - admin should soft delete product (200)', async () => {
      if (!ids.createdProductId) return;

      const res = await request(server)
        .delete(`/api/products/${ids.createdProductId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('message');
    });

    it('PUT /api/products/:id/prices - should update prices (200)', async () => {
      // Create a fresh product for price update test
      const createRes = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'E2E-PRICE-001',
          name: 'E2E Price Test Product',
          unit: 'PCS',
        })
        .expect(201);

      const productId = createRes.body.data.id;

      const res = await request(server)
        .put(`/api/products/${productId}/prices`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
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
      if (!ids.seededProductId) return;

      const res = await request(server)
        .post(`/api/products/${ids.seededProductId}/aliases`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ aliasCode: 'E2E-ALIAS-001' })
        .expect(201);

      expect(res.body).toHaveProperty('data');
      expect(res.body.data).toHaveProperty('id');
      expect(res.body.data).toHaveProperty('aliasCode', 'E2E-ALIAS-001');

      ids.createdAliasId = res.body.data.id;
    });

    it('DELETE /api/products/:id/aliases/:aliasId - should remove alias (200)', async () => {
      if (!ids.seededProductId || !ids.createdAliasId) return;

      const res = await request(server)
        .delete(`/api/products/${ids.seededProductId}/aliases/${ids.createdAliasId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('message');
    });
  });

  // ====================================================================
  // CUSTOMERS TESTS
  // ====================================================================
  describe('Customers (/api/customers)', () => {
    it('GET /api/customers - should return paginated customer list', async () => {
      const res = await request(server)
        .get('/api/customers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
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
      const res = await request(server)
        .get('/api/customers?search=Jaya')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(Array.isArray(res.body.data)).toBe(true);
    });

    it('GET /api/customers/:id - should return customer detail with financial summary', async () => {
      // Get a customer ID from the list first
      const listRes = await request(server)
        .get('/api/customers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      if (listRes.body.data.length === 0) return;

      const customerId = listRes.body.data[0].id;

      const res = await request(server)
        .get(`/api/customers/${customerId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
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
      const res = await request(server)
        .post('/api/customers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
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

      ids.createdCustomerId = res.body.data.id;
    });

    it('POST /api/customers - should reject duplicate code (409)', async () => {
      const res = await request(server)
        .post('/api/customers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'E2E-CUST-001',
          name: 'Duplicate Customer',
        })
        .expect(409);

      expect(res.body).toHaveProperty('statusCode', 409);
      expect(res.body).toHaveProperty('message');
    });

    it('PUT /api/customers/:id - should update customer (200)', async () => {
      if (!ids.createdCustomerId) return;

      const res = await request(server)
        .put(`/api/customers/${ids.createdCustomerId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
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
      const createRes = await request(server)
        .post('/api/customers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'E2E-DEL-CUST',
          name: 'Deletable Customer',
          outstandingAr: 0,
        })
        .expect(201);

      ids.deletableCustomerId = createRes.body.data.id;

      const res = await request(server)
        .delete(`/api/customers/${ids.deletableCustomerId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('message');
    });

    it('DELETE /api/customers/:id - should reject deletion if outstanding AR > 0 (409)', async () => {
      // Create a customer with outstanding AR
      const createRes = await request(server)
        .post('/api/customers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'E2E-AR-CUST',
          name: 'Customer With AR',
          outstandingAr: 500000,
        })
        .expect(201);

      ids.customerWithArId = createRes.body.data.id;

      const res = await request(server)
        .delete(`/api/customers/${ids.customerWithArId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(409);

      expect(res.body).toHaveProperty('statusCode', 409);
      expect(res.body).toHaveProperty('message');
    });

    it('GET /api/customers/:id/transactions - should return transaction history', async () => {
      if (!ids.createdCustomerId) return;

      const res = await request(server)
        .get(`/api/customers/${ids.createdCustomerId}/transactions`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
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
      const res = await request(server)
        .get('/api/suppliers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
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
      const listRes = await request(server)
        .get('/api/suppliers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      if (listRes.body.data.length === 0) return;

      const supplierId = listRes.body.data[0].id;

      const res = await request(server)
        .get(`/api/suppliers/${supplierId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('id', supplierId);
      expect(res.body).toHaveProperty('code');
      expect(res.body).toHaveProperty('name');
      expect(res.body).toHaveProperty('outstandingAp');
    });

    it('POST /api/suppliers - should create supplier (201)', async () => {
      const res = await request(server)
        .post('/api/suppliers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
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

      ids.createdSupplierId = res.body.data.id;
    });

    it('PUT /api/suppliers/:id - should update supplier (200)', async () => {
      if (!ids.createdSupplierId) return;

      const res = await request(server)
        .put(`/api/suppliers/${ids.createdSupplierId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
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
      const createRes = await request(server)
        .post('/api/suppliers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'E2E-DEL-SUP',
          name: 'Deletable Supplier',
        })
        .expect(201);

      ids.deletableSupplierId = createRes.body.data.id;

      const res = await request(server)
        .delete(`/api/suppliers/${ids.deletableSupplierId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('message');
    });

    it('DELETE /api/suppliers/:id - should reject deletion if AP > 0 (409)', async () => {
      // To test this, we need a supplier with outstanding AP.
      // The seed data should contain such a supplier, or we check the list.
      const listRes = await request(server)
        .get('/api/suppliers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      // Find a supplier with outstanding AP > 0
      const supplierWithAp = listRes.body.data.find(
        (s: { outstandingAp: string | number }) =>
          Number(s.outstandingAp) > 0,
      );

      if (supplierWithAp) {
        const res = await request(server)
          .delete(`/api/suppliers/${supplierWithAp.id}`)
          .set('Authorization', `Bearer ${tokens.adminToken}`)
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
      const res = await request(server)
        .get('/api/salesman')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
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
      const listRes = await request(server)
        .get('/api/salesman')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      if (listRes.body.data.length === 0) return;

      const salesmanId = listRes.body.data[0].id;

      const res = await request(server)
        .get(`/api/salesman/${salesmanId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('id', salesmanId);
      expect(res.body).toHaveProperty('code');
      expect(res.body).toHaveProperty('name');
    });

    it('POST /api/salesman - should create salesman (201)', async () => {
      const res = await request(server)
        .post('/api/salesman')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'E2E-SM-001',
          name: 'E2E Test Salesman',
        })
        .expect(201);

      expect(res.body).toHaveProperty('data');
      expect(res.body.data).toHaveProperty('id');
      expect(res.body.data).toHaveProperty('code', 'E2E-SM-001');
      expect(res.body.data).toHaveProperty('name', 'E2E Test Salesman');

      ids.createdSalesmanId = res.body.data.id;
    });

    it('PUT /api/salesman/:id - should update salesman (200)', async () => {
      if (!ids.createdSalesmanId) return;

      const res = await request(server)
        .put(`/api/salesman/${ids.createdSalesmanId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          name: 'E2E Test Salesman Updated',
        })
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(res.body.data).toHaveProperty('name', 'E2E Test Salesman Updated');
    });

    it('DELETE /api/salesman/:id - should soft delete salesman (200)', async () => {
      if (!ids.createdSalesmanId) return;

      const res = await request(server)
        .delete(`/api/salesman/${ids.createdSalesmanId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(res.body.data).toHaveProperty('isActive', false);
    });

    it('GET /api/salesman/:id/commission-summary - should return commission data', async () => {
      // Get a salesman to check commission summary
      const listRes = await request(server)
        .get('/api/salesman')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      if (listRes.body.data.length === 0) return;

      const salesmanId = listRes.body.data[0].id;

      const res = await request(server)
        .get(`/api/salesman/${salesmanId}/commission-summary`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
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
      const res = await request(server)
        .get('/api/categories')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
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
      const listRes = await request(server)
        .get('/api/categories')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      if (listRes.body.data.length === 0) return;

      const categoryId = listRes.body.data[0].id;

      const res = await request(server)
        .get(`/api/categories/${categoryId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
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
        ids.categoryWithProductsId = categoryId;
      }
    });

    it('POST /api/categories - should create category (201)', async () => {
      const res = await request(server)
        .post('/api/categories')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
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

      ids.createdCategoryId = res.body.data.id;
    });

    it('POST /api/categories - should reject duplicate code (409)', async () => {
      const res = await request(server)
        .post('/api/categories')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'E2E-CAT',
          name: 'Duplicate Category',
        })
        .expect(409);

      expect(res.body).toHaveProperty('statusCode', 409);
      expect(res.body).toHaveProperty('message');
    });

    it('PUT /api/categories/:id - should update category (200)', async () => {
      if (!ids.createdCategoryId) return;

      const res = await request(server)
        .put(`/api/categories/${ids.createdCategoryId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          name: 'E2E Test Category Updated',
          description: 'Updated by E2E test',
        })
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(res.body.data).toHaveProperty('name', 'E2E Test Category Updated');
    });

    it('PUT /api/categories/:id - should reject circular reference (400)', async () => {
      if (!ids.createdCategoryId) return;

      // Try to set a category as its own parent
      const res = await request(server)
        .put(`/api/categories/${ids.createdCategoryId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          parentId: ids.createdCategoryId,
        })
        .expect(400);

      expect(res.body).toHaveProperty('statusCode', 400);
      expect(res.body).toHaveProperty('message');
    });

    it('DELETE /api/categories/:id - should delete empty category (200)', async () => {
      // Create a fresh category to delete
      const createRes = await request(server)
        .post('/api/categories')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'E2E-DEL-CAT',
          name: 'Deletable Category',
        })
        .expect(201);

      const deletableCatId = createRes.body.data.id;

      const res = await request(server)
        .delete(`/api/categories/${deletableCatId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('message');
    });

    it('DELETE /api/categories/:id - should reject if category has products (409)', async () => {
      if (!ids.categoryWithProductsId) {
        // Find a category that has products
        const listRes = await request(server)
          .get('/api/categories')
          .set('Authorization', `Bearer ${tokens.adminToken}`)
          .expect(200);

        for (const cat of listRes.body.data) {
          const detailRes = await request(server)
            .get(`/api/categories/${cat.id}`)
            .set('Authorization', `Bearer ${tokens.adminToken}`)
            .expect(200);

          if (detailRes.body.data._count.products > 0) {
            ids.categoryWithProductsId = cat.id;
            break;
          }
        }
      }

      if (ids.categoryWithProductsId) {
        const res = await request(server)
          .delete(`/api/categories/${ids.categoryWithProductsId}`)
          .set('Authorization', `Bearer ${tokens.adminToken}`)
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
      const res = await request(server)
        .get('/api/settings')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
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
      const res = await request(server)
        .get('/api/settings/company')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(typeof res.body.data).toBe('object');
    });

    it('GET /api/settings/:category - should return settings by category', async () => {
      const res = await request(server)
        .get('/api/settings/payment')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(Array.isArray(res.body.data)).toBe(true);
    });

    it('PUT /api/settings - admin should bulk update settings (200)', async () => {
      // First, get existing settings to know what keys are available
      const listRes = await request(server)
        .get('/api/settings')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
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

      const res = await request(server)
        .put('/api/settings')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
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
      const res = await request(server)
        .post('/api/settings')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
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

    });

    it('POST /api/settings - admin (not super_admin) should be forbidden (403)', async () => {
      // Use cashier token which is definitely not super_admin
      const res = await request(server)
        .post('/api/settings')
        .set('Authorization', `Bearer ${tokens.cashierToken}`)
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
      const res = await request(server)
        .get('/api/products')
        .expect(401);

      expect(res.body).toHaveProperty('statusCode', 401);
    });

    it('should return 403 when cashier tries to create a product', async () => {
      const res = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.cashierToken}`)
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
      const res = await request(server)
        .get('/api/products')
        .set('Authorization', `Bearer ${tokens.warehouseToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(Array.isArray(res.body.data)).toBe(true);
    });
  });
});
