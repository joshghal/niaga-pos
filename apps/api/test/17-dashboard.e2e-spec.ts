import * as request from 'supertest';
import { getServer, tokens } from './helpers/test-state';

describe('17-dashboard (Phase 8)', () => {
  let server: any;

  beforeAll(async () => {
    server = await getServer();
  });

  afterAll(() => {
    // closeApp() moved to file 18 (last test file)
  });

  // =========================================================================
  // DASHBOARD ENDPOINT
  // =========================================================================
  describe('GET /api/dashboard', () => {
    it('should return dashboard data with all required keys', async () => {
      const res = await request(server)
        .get('/api/dashboard')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('salesToday');
      expect(res.body).toHaveProperty('purchasesToday');
      expect(res.body).toHaveProperty('receivables');
      expect(res.body).toHaveProperty('payables');
      expect(res.body).toHaveProperty('lowStockProducts');
      expect(res.body).toHaveProperty('giroDueSoon');
      expect(res.body).toHaveProperty('recentSales');
    });

    it('should have correct salesToday shape', async () => {
      const res = await request(server)
        .get('/api/dashboard')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(typeof res.body.salesToday.count).toBe('number');
      expect(typeof res.body.salesToday.total).toBe('number');
    });

    it('should include profit for admin role', async () => {
      const res = await request(server)
        .get('/api/dashboard')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      // Admin should see profit (even if 0)
      expect(res.body.salesToday).toHaveProperty('profit');
      expect(typeof res.body.salesToday.profit).toBe('number');
    });

    it('should NOT include profit for cashier role', async () => {
      const res = await request(server)
        .get('/api/dashboard')
        .set('Authorization', `Bearer ${tokens.cashierToken}`)
        .expect(200);

      expect(res.body.salesToday.profit).toBeUndefined();
    });

    it('should return lowStockProducts as array', async () => {
      const res = await request(server)
        .get('/api/dashboard')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(Array.isArray(res.body.lowStockProducts)).toBe(true);
    });

    it('should return giroDueSoon as array', async () => {
      const res = await request(server)
        .get('/api/dashboard')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(Array.isArray(res.body.giroDueSoon)).toBe(true);
    });

    it('should return recentSales as array', async () => {
      const res = await request(server)
        .get('/api/dashboard')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(Array.isArray(res.body.recentSales)).toBe(true);
    });

    it('should be accessible by cashier (no role restriction)', async () => {
      await request(server)
        .get('/api/dashboard')
        .set('Authorization', `Bearer ${tokens.cashierToken}`)
        .expect(200);
    });
  });
});
