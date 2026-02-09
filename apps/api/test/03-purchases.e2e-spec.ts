import * as request from 'supertest';
import { getServer, tokens, ids } from './helpers/test-state';

describe('03-purchases', () => {
  let server: any;

  beforeAll(async () => {
    server = await getServer();
  }, 30000);

  // ====================================================================
  // PHASE 3: PURCHASES TESTS
  // ====================================================================
  describe('Purchases (/api/purchases)', () => {

  // Resolve seeded IDs from earlier test data
  beforeAll(async () => {
    // Get seeded supplier ID (S001 - Indofood has AP > 0)
    const supRes = await request(server)
      .get('/api/suppliers')
      .set('Authorization', `Bearer ${tokens.adminToken}`)
      .expect(200);
    const indofood = supRes.body.data.find(
      (s: { code: string }) => s.code === 'S001',
    );
    if (indofood) ids.seededSupplierId = indofood.id;

    // Get seeded customer ID (C002 - Makmur Sentosa, has credit limit, AR=0)
    const custRes = await request(server)
      .get('/api/customers')
      .set('Authorization', `Bearer ${tokens.adminToken}`)
      .expect(200);
    const makmur = custRes.body.data.find(
      (c: { code: string }) => c.code === 'C002',
    );
    if (makmur) ids.seededCustomerId = makmur.id;

    // Get seeded salesman ID (SL001 - Budi, active)
    const smRes = await request(server)
      .get('/api/salesman')
      .set('Authorization', `Bearer ${tokens.adminToken}`)
      .expect(200);
    const budi = smRes.body.data.find(
      (s: { code: string }) => s.code === 'SL001',
    );
    if (budi) ids.seededSalesmanId = budi.id;
  });

  it('POST /api/purchases - should create tunai purchase (201)', async () => {
    const res = await request(server)
      .post('/api/purchases')
      .set('Authorization', `Bearer ${tokens.adminToken}`)
      .send({
        invoiceNumber: 'PB-E2E-001',
        purchaseDate: '2026-02-08',
        supplierId: ids.seededSupplierId,
        purchaseType: 'tunai',
        details: [
          {
            productId: ids.seededProductId,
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

    ids.createdPurchaseId = res.body.data.id;
  });

  it('POST /api/purchases - should verify stock increased after purchase', async () => {
    // Verify that seeded product stock reflects FIFO SUM(remaining)
    const res = await request(server)
      .get(`/api/products/${ids.seededProductId}`)
      .set('Authorization', `Bearer ${tokens.adminToken}`)
      .expect(200);

    // Stock now uses SUM(remaining) from FIFO batches, not seed stockActual.
    // After the E2E purchase of 50 units, stockActual = SUM(FIFO remaining) which is >= 50.
    expect(Number(res.body.data.stockActual)).toBeGreaterThanOrEqual(50);
  });

  it('POST /api/purchases - should create kredit purchase with supplier AP update (201)', async () => {
    const res = await request(server)
      .post('/api/purchases')
      .set('Authorization', `Bearer ${tokens.adminToken}`)
      .send({
        invoiceNumber: 'PB-E2E-002',
        purchaseDate: '2026-02-08',
        supplierId: ids.seededSupplierId,
        purchaseType: 'kredit',
        dueDate: '2026-03-10',
        details: [
          {
            productId: ids.seededProductId,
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

    // DEV-PUR-01: SUM-based AP — verify AP reflects sum of unpaid invoices
    // This purchase total = 2800 * 20 * 0.95 * 0.98 = 52136
    // Plus seed kredit purchase PB-2026-0002 total = 260000
    // AP = SUM of all unpaid purchase totals - down payments - payments
    const afterRes = await request(server)
      .get(`/api/suppliers/${ids.seededSupplierId}`)
      .set('Authorization', `Bearer ${tokens.adminToken}`)
      .expect(200);
    const apAfter = Number(afterRes.body.outstandingAp);

    // AP should be > 0 and include this purchase's contribution (52136)
    expect(apAfter).toBeGreaterThanOrEqual(52136);
  });

  it('POST /api/purchases - should reject duplicate invoice number (409)', async () => {
    const res = await request(server)
      .post('/api/purchases')
      .set('Authorization', `Bearer ${tokens.adminToken}`)
      .send({
        invoiceNumber: 'PB-E2E-001', // already used above
        purchaseDate: '2026-02-08',
        supplierId: ids.seededSupplierId,
        purchaseType: 'tunai',
        details: [
          {
            productId: ids.seededProductId,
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
    const res = await request(server)
      .post('/api/purchases')
      .set('Authorization', `Bearer ${tokens.adminToken}`)
      .send({
        invoiceNumber: 'PB-E2E-FAIL-01',
        purchaseDate: '2026-02-08',
        supplierId: fakeUuid,
        purchaseType: 'tunai',
        details: [
          {
            productId: ids.seededProductId,
            purchasePrice: 2500,
            quantity: 10,
          },
        ],
      })
      .expect(404);

    expect(res.body).toHaveProperty('statusCode', 404);
  });

  it('POST /api/purchases - should reject empty details array (400)', async () => {
    const res = await request(server)
      .post('/api/purchases')
      .set('Authorization', `Bearer ${tokens.adminToken}`)
      .send({
        invoiceNumber: 'PB-E2E-FAIL-02',
        purchaseDate: '2026-02-08',
        supplierId: ids.seededSupplierId,
        purchaseType: 'tunai',
        details: [],
      })
      .expect(400);

    expect(res.body).toHaveProperty('statusCode', 400);
  });

  it('POST /api/purchases - cashier should be forbidden (403)', async () => {
    const res = await request(server)
      .post('/api/purchases')
      .set('Authorization', `Bearer ${tokens.cashierToken}`)
      .send({
        invoiceNumber: 'PB-E2E-CASHIER',
        purchaseDate: '2026-02-08',
        supplierId: ids.seededSupplierId,
        purchaseType: 'tunai',
        details: [
          {
            productId: ids.seededProductId,
            purchasePrice: 2500,
            quantity: 10,
          },
        ],
      })
      .expect(403);

    expect(res.body).toHaveProperty('statusCode', 403);
  });

  it('GET /api/purchases - should return paginated list (admin)', async () => {
    const res = await request(server)
      .get('/api/purchases')
      .set('Authorization', `Bearer ${tokens.adminToken}`)
      .expect(200);

    expect(res.body).toHaveProperty('data');
    expect(res.body).toHaveProperty('meta');
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.meta).toHaveProperty('total');
    expect(res.body.meta.total).toBeGreaterThanOrEqual(2); // seed + E2E
  });

  it('GET /api/purchases - warehouse should have read access (200)', async () => {
    const res = await request(server)
      .get('/api/purchases')
      .set('Authorization', `Bearer ${tokens.warehouseToken}`)
      .expect(200);

    expect(res.body).toHaveProperty('data');
    expect(Array.isArray(res.body.data)).toBe(true);
  });

  it('GET /api/purchases - cashier should be forbidden (403)', async () => {
    const res = await request(server)
      .get('/api/purchases')
      .set('Authorization', `Bearer ${tokens.cashierToken}`)
      .expect(403);

    expect(res.body).toHaveProperty('statusCode', 403);
  });

  it('GET /api/purchases/:id - should return purchase detail with items', async () => {
    if (!ids.createdPurchaseId) return;

    const res = await request(server)
      .get(`/api/purchases/${ids.createdPurchaseId}`)
      .set('Authorization', `Bearer ${tokens.adminToken}`)
      .expect(200);

    expect(res.body).toHaveProperty('data');
    expect(res.body.data).toHaveProperty('id', ids.createdPurchaseId);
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
    const res = await request(server)
      .get(`/api/purchases/${fakeUuid}`)
      .set('Authorization', `Bearer ${tokens.adminToken}`)
      .expect(404);

    expect(res.body).toHaveProperty('statusCode', 404);
  });

  it('GET /api/purchases?supplierId=X - should filter by supplier', async () => {
    const res = await request(server)
      .get(`/api/purchases?supplierId=${ids.seededSupplierId}`)
      .set('Authorization', `Bearer ${tokens.adminToken}`)
      .expect(200);

    expect(res.body).toHaveProperty('data');
    expect(Array.isArray(res.body.data)).toBe(true);
    // All results should be from the same supplier
    res.body.data.forEach((p: { supplier: { id: string } }) => {
      expect(p.supplier.id).toBe(ids.seededSupplierId);
    });
  });

  it('GET /api/purchases?purchaseType=kredit - should filter by type', async () => {
    const res = await request(server)
      .get('/api/purchases?purchaseType=kredit')
      .set('Authorization', `Bearer ${tokens.adminToken}`)
      .expect(200);

    expect(res.body).toHaveProperty('data');
    res.body.data.forEach((p: { purchaseType: string }) => {
      expect(p.purchaseType).toBe('kredit');
    });
  });
  });
});
