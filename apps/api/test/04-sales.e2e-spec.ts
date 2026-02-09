import * as request from 'supertest';
import { getServer, tokens, ids } from './helpers/test-state';

describe('04-sales', () => {
  let server: any;

  beforeAll(async () => {
    server = await getServer();
  }, 30000);

  // ====================================================================
  // PHASE 3: SALES TESTS (FIFO consumption)
  // ====================================================================
  describe('Sales (/api/sales)', () => {
    let stockBefore: number;

  it('should capture stock before sale', async () => {
    const res = await request(server)
      .get(`/api/products/${ids.seededProductId}`)
      .set('Authorization', `Bearer ${tokens.adminToken}`)
      .expect(200);
    stockBefore = Number(res.body.data.stockActual);
    expect(stockBefore).toBeGreaterThan(0);
  });

  it('POST /api/sales - should create tunai sale with FIFO (201)', async () => {
    const res = await request(server)
      .post('/api/sales')
      .set('Authorization', `Bearer ${tokens.adminToken}`)
      .send({
        saleDate: '2026-02-08',
        paymentType: 'tunai',
        customerId: ids.seededCustomerId,
        items: [
          {
            productId: ids.seededProductId,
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

    ids.createdSaleId = res.body.data.id;
  });

  it('POST /api/sales - should verify stock decreased after sale', async () => {
    const res = await request(server)
      .get(`/api/products/${ids.seededProductId}`)
      .set('Authorization', `Bearer ${tokens.adminToken}`)
      .expect(200);

    const stockAfter = Number(res.body.data.stockActual);
    // E1: stockActual is now FIFO-reconciled (SUM of remaining batches)
    // After selling 10 units, stock should be less than before
    expect(stockAfter).toBeLessThan(stockBefore);
    expect(stockAfter).toBeGreaterThanOrEqual(0);
    // Update stockBefore for subsequent tests
    stockBefore = stockAfter;
  });

  it('GET /api/sales/:id - should show FIFO traceability (purchaseDetail link)', async () => {
    if (!ids.createdSaleId) return;

    const res = await request(server)
      .get(`/api/sales/${ids.createdSaleId}`)
      .set('Authorization', `Bearer ${tokens.adminToken}`)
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
    const custBefore = await request(server)
      .get(`/api/customers/${ids.seededCustomerId}`)
      .set('Authorization', `Bearer ${tokens.adminToken}`)
      .expect(200);
    const arBefore = Number(custBefore.body.outstandingAr);

    const res = await request(server)
      .post('/api/sales')
      .set('Authorization', `Bearer ${tokens.adminToken}`)
      .send({
        saleDate: '2026-02-08',
        paymentType: 'kredit',
        customerId: ids.seededCustomerId,
        dueDate: '2026-03-10',
        items: [
          {
            productId: ids.seededProductId,
            sellPrice: 3500,
            quantity: 5,
          },
        ],
      })
      .expect(201);

    expect(res.body.data).toHaveProperty('settlement', 'belum_lunas');
    expect(res.body.data).toHaveProperty('dueDate');

    // Verify customer AR increased
    const custAfter = await request(server)
      .get(`/api/customers/${ids.seededCustomerId}`)
      .set('Authorization', `Bearer ${tokens.adminToken}`)
      .expect(200);
    const arAfter = Number(custAfter.body.outstandingAr);

    expect(arAfter).toBeGreaterThan(arBefore);
  });

  it('POST /api/sales - should reject kredit without customer (400)', async () => {
    const res = await request(server)
      .post('/api/sales')
      .set('Authorization', `Bearer ${tokens.adminToken}`)
      .send({
        saleDate: '2026-02-08',
        paymentType: 'kredit',
        // No customerId
        items: [
          {
            productId: ids.seededProductId,
            sellPrice: 3500,
            quantity: 1,
          },
        ],
      })
      .expect(400);

    expect(res.body).toHaveProperty('statusCode', 400);
  });

  it('POST /api/sales - should reject insufficient stock', async () => {
    const res = await request(server)
      .post('/api/sales')
      .set('Authorization', `Bearer ${tokens.adminToken}`)
      .send({
        saleDate: '2026-02-08',
        paymentType: 'tunai',
        items: [
          {
            productId: ids.seededProductId,
            sellPrice: 3500,
            quantity: 999999,
          },
        ],
      });

    // Should fail (500 from FIFO error or 400)
    expect(res.status).toBeGreaterThanOrEqual(400);
  });

  it('POST /api/sales - should reject empty items (400)', async () => {
    const res = await request(server)
      .post('/api/sales')
      .set('Authorization', `Bearer ${tokens.adminToken}`)
      .send({
        saleDate: '2026-02-08',
        paymentType: 'tunai',
        items: [],
      })
      .expect(400);

    expect(res.body).toHaveProperty('statusCode', 400);
  });

  it('GET /api/sales - should return paginated list', async () => {
    const res = await request(server)
      .get('/api/sales')
      .set('Authorization', `Bearer ${tokens.adminToken}`)
      .expect(200);

    expect(res.body).toHaveProperty('data');
    expect(res.body).toHaveProperty('meta');
    expect(Array.isArray(res.body.data)).toBe(true);
    // Should include seeded sale + E2E sales
    expect(res.body.meta.total).toBeGreaterThanOrEqual(2);
  });

  it('GET /api/sales?paymentType=kredit - should filter by payment type', async () => {
    const res = await request(server)
      .get('/api/sales?paymentType=kredit')
      .set('Authorization', `Bearer ${tokens.adminToken}`)
      .expect(200);

    expect(res.body).toHaveProperty('data');
    res.body.data.forEach((s: { paymentType: string }) => {
      expect(s.paymentType).toBe('kredit');
    });
  });

  it('GET /api/sales/:id - should return 404 for non-existent UUID', async () => {
    const fakeUuid = '00000000-0000-0000-0000-000000000000';
    await request(server)
      .get(`/api/sales/${fakeUuid}`)
      .set('Authorization', `Bearer ${tokens.adminToken}`)
      .expect(404);
  });

  it('DELETE /api/sales/:id/cancel - should cancel sale with FIFO reversal', async () => {
    if (!ids.createdSaleId) return;

    // Capture stock before cancel
    const prodBefore = await request(server)
      .get(`/api/products/${ids.seededProductId}`)
      .set('Authorization', `Bearer ${tokens.adminToken}`)
      .expect(200);
    const stockBeforeCancel = Number(prodBefore.body.data.stockActual);

    const res = await request(server)
      .delete(`/api/sales/${ids.createdSaleId}/cancel`)
      .set('Authorization', `Bearer ${tokens.adminToken}`)
      .send({ reason: 'E2E test cancellation' })
      .expect(200);

    expect(res.body).toHaveProperty('message');
    expect(res.body).toHaveProperty('cancellationNo');
    expect(res.body.cancellationNo).toContain('BTL-');

    // Verify stock restored (+10 from cancelled sale)
    const prodAfter = await request(server)
      .get(`/api/products/${ids.seededProductId}`)
      .set('Authorization', `Bearer ${tokens.adminToken}`)
      .expect(200);
    const stockAfterCancel = Number(prodAfter.body.data.stockActual);
    expect(stockAfterCancel).toBe(stockBeforeCancel + 10);
  });

  it('DELETE /api/sales/:id/cancel - cashier should be forbidden (403)', async () => {
    // Create a sale to attempt cancellation
    const saleRes = await request(server)
      .post('/api/sales')
      .set('Authorization', `Bearer ${tokens.adminToken}`)
      .send({
        saleDate: '2026-02-08',
        paymentType: 'tunai',
        items: [
          {
            productId: ids.seededProductId,
            sellPrice: 3500,
            quantity: 1,
          },
        ],
      })
      .expect(201);

    await request(server)
      .delete(`/api/sales/${saleRes.body.data.id}/cancel`)
      .set('Authorization', `Bearer ${tokens.cashierToken}`)
      .send({ reason: 'Should fail' })
      .expect(403);
  });
  });
});
