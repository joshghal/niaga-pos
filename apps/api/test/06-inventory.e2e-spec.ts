import * as request from 'supertest';
import { getServer, tokens, ids } from './helpers/test-state';

describe('06-inventory.e2e-spec', () => {
  let server: any;

  beforeAll(async () => {
    server = await getServer();
  }, 30000);

  describe('Inventory (/api/inventory)', () => {
    let stockBeforeAdjustment: number;

    it('POST /api/inventory/adjustments - should create stock adjustment (201)', async () => {
      // Get current stock
      const prodRes = await request(server)
        .get(`/api/products/${ids.seededProductId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      stockBeforeAdjustment = Number(prodRes.body.data.stockActual);

      // A4: VB6 only supports stock DECREASE adjustments
      const decrease = 5;
      const newStock = stockBeforeAdjustment - decrease;

      const res = await request(server)
        .post('/api/inventory/adjustments')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          adjustmentDate: '2026-02-08',
          productId: ids.seededProductId,
          actualStock: newStock,
          reason: 'E2E test adjustment - stock count correction',
        })
        .expect(201);

      expect(res.body).toHaveProperty('message');
      expect(res.body).toHaveProperty('data');
      expect(res.body.data).toHaveProperty('referenceNo');
      expect(res.body.data.referenceNo).toMatch(/^SA-/);
      expect(Number(res.body.data.stockBefore)).toBe(stockBeforeAdjustment);
      expect(Number(res.body.data.stockAfter)).toBeLessThanOrEqual(newStock);
      expect(Number(res.body.data.difference)).toBe(-decrease);
      expect(res.body.data).toHaveProperty('product');
      expect(res.body.data.product).toHaveProperty('code');
    });

    it('POST /api/inventory/adjustments - negative adjustment (stock decrease)', async () => {
      const prodRes = await request(server)
        .get(`/api/products/${ids.seededProductId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      const currentStock = Number(prodRes.body.data.stockActual);
      const newStock = currentStock - 10;

      const res = await request(server)
        .post('/api/inventory/adjustments')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          adjustmentDate: '2026-02-08',
          productId: ids.seededProductId,
          actualStock: newStock,
          reason: 'Damaged goods',
        })
        .expect(201);

      expect(Number(res.body.data.difference)).toBe(-10);
      expect(Number(res.body.data.qtyOut)).toBe(10);
    });

    it('POST /api/inventory/adjustments - should reject non-existent product (404)', async () => {
      const fakeUuid = '00000000-0000-0000-0000-000000000000';
      await request(server)
        .post('/api/inventory/adjustments')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          adjustmentDate: '2026-02-08',
          productId: fakeUuid,
          actualStock: 100,
        })
        .expect(404);
    });

    it('POST /api/inventory/adjustments - cashier should be forbidden (403)', async () => {
      await request(server)
        .post('/api/inventory/adjustments')
        .set('Authorization', `Bearer ${tokens.cashierToken}`)
        .send({
          adjustmentDate: '2026-02-08',
          productId: ids.seededProductId,
          actualStock: 100,
        })
        .expect(403);
    });

    it('GET /api/inventory/adjustments - should return paginated list', async () => {
      const res = await request(server)
        .get('/api/inventory/adjustments')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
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
      const prodBefore = await request(server)
        .get(`/api/products/${ids.seededProductId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      const stockBefore = Number(prodBefore.body.data.stockActual);

      const res = await request(server)
        .post('/api/inventory/transfers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          transferDate: '2026-02-08',
          destination: 'Gudang Cabang Surabaya',
          items: [
            {
              productId: ids.seededProductId,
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
      const prodAfter = await request(server)
        .get(`/api/products/${ids.seededProductId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(Number(prodAfter.body.data.stockActual)).toBe(stockBefore - 5);
    });

    it('POST /api/inventory/transfers - should reject insufficient stock (400)', async () => {
      const res = await request(server)
        .post('/api/inventory/transfers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          transferDate: '2026-02-08',
          destination: 'Somewhere',
          items: [
            {
              productId: ids.seededProductId,
              quantity: 999999,
            },
          ],
        })
        .expect(400);

      expect(res.body).toHaveProperty('statusCode', 400);
      expect(res.body.message).toContain('tidak cukup');
    });

    it('POST /api/inventory/transfers - should reject empty items (400)', async () => {
      const res = await request(server)
        .post('/api/inventory/transfers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          transferDate: '2026-02-08',
          items: [],
        })
        .expect(400);

      expect(res.body).toHaveProperty('statusCode', 400);
    });

    it('POST /api/inventory/transfers - cashier should be forbidden (403)', async () => {
      await request(server)
        .post('/api/inventory/transfers')
        .set('Authorization', `Bearer ${tokens.cashierToken}`)
        .send({
          transferDate: '2026-02-08',
          items: [{ productId: ids.seededProductId, quantity: 1 }],
        })
        .expect(403);
    });

    it('GET /api/inventory/transfers - should return paginated list', async () => {
      const res = await request(server)
        .get('/api/inventory/transfers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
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
      const res = await request(server)
        .get(`/api/inventory/mutations?productId=${ids.seededProductId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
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
      await request(server)
        .get(`/api/inventory/mutations?productId=${fakeUuid}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(404);
    });
  });
});
