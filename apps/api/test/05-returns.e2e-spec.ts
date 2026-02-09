import * as request from 'supertest';
import { getServer, tokens, ids } from './helpers/test-state';

describe('05-returns.e2e-spec', () => {
  let server: any;

  beforeAll(async () => {
    server = await getServer();
  }, 30000);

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
      saleProductId = ids.seededProductId;

      // Create a sale with qty=20 so we can do partial returns
      const saleRes = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleDate: '2026-02-08',
          paymentType: 'tunai',
          customerId: ids.seededCustomerId,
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
      const purchRes = await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          invoiceNumber: 'PB-E2E-RTN-001',
          purchaseDate: '2026-02-08',
          supplierId: ids.seededSupplierId,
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
      const prodRes = await request(server)
        .get(`/api/products/${saleProductId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      stockBeforeSaleReturn = Number(prodRes.body.data.stockActual);
    });

      it('POST /api/returns/sales - should create sale return with stock restore (201)', async () => {
      const res = await request(server)
        .post('/api/returns/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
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
      const prodAfter = await request(server)
        .get(`/api/products/${saleProductId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(Number(prodAfter.body.data.stockActual)).toBe(
        stockBeforeSaleReturn + 5,
      );
    });

    it('POST /api/returns/sales - should allow partial return (second return on same sale)', async () => {
      const res = await request(server)
        .post('/api/returns/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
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
      const res = await request(server)
        .post('/api/returns/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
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
      if (!ids.createdSaleId) return;

      const res = await request(server)
        .post('/api/returns/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleHeaderId: ids.createdSaleId,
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
      await request(server)
        .post('/api/returns/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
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
      const prodBefore = await request(server)
        .get(`/api/products/${saleProductId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      const stockBefore = Number(prodBefore.body.data.stockActual);

      const supBefore = await request(server)
        .get(`/api/suppliers/${ids.seededSupplierId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      const apBefore = Number(supBefore.body.outstandingAp);

      const res = await request(server)
        .post('/api/returns/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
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
      const prodAfter = await request(server)
        .get(`/api/products/${saleProductId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(Number(prodAfter.body.data.stockActual)).toBe(stockBefore - 8);

      // Verify supplier AP decreased (kredit purchase)
      const supAfter = await request(server)
        .get(`/api/suppliers/${ids.seededSupplierId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(Number(supAfter.body.outstandingAp)).toBeLessThan(apBefore);
    });

    it('POST /api/returns/purchases - should reject over-return (400)', async () => {
      // Purchase was 30 units, returned 8, try to return 25 more (> 22 remaining)
      const res = await request(server)
        .post('/api/returns/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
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
      await request(server)
        .post('/api/returns/purchases')
        .set('Authorization', `Bearer ${tokens.cashierToken}`)
        .send({
          purchaseHeaderId: purchaseIdForReturn,
          returnDate: '2026-02-08',
          productId: saleProductId,
          quantity: 1,
        })
        .expect(403);
    });

    it('GET /api/returns/sales - should return paginated sale returns', async () => {
      const res = await request(server)
        .get('/api/returns/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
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
      const res = await request(server)
        .get('/api/returns/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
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
      const saleRes = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.cashierToken}`)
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

      const res = await request(server)
        .post('/api/returns/sales')
        .set('Authorization', `Bearer ${tokens.cashierToken}`)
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
});
