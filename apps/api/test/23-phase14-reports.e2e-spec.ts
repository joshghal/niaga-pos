import * as request from 'supertest';
import { getServer, tokens } from './helpers/test-state';

describe('Phase 14 — Reports & Schema', () => {
  let server: any;

  beforeAll(async () => {
    server = await getServer();
  });

  // ====================================================================
  // PKP Tax Report
  // ====================================================================

  describe('PKP Tax Report', () => {
    it('GET /api/reports/tax/pkp → returns data array', async () => {
      const res = await request(server)
        .get('/api/reports/tax/pkp')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(res.body).toHaveProperty('data');
      expect(Array.isArray(res.body.data)).toBe(true);
    });

    it('GET /api/reports/tax/pkp → filters by date range', async () => {
      const res = await request(server)
        .get('/api/reports/tax/pkp')
        .query({ dateFrom: '2020-01-01', dateTo: '2020-12-31' })
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(res.body).toHaveProperty('data');
      expect(Array.isArray(res.body.data)).toBe(true);
    });

    it('GET /api/reports/tax/pkp → requires admin role (cashier gets 403)', async () => {
      await request(server)
        .get('/api/reports/tax/pkp')
        .set('Authorization', `Bearer ${tokens.cashierToken}`)
        .expect(403);
    });
  });

  // ====================================================================
  // Customer x Product Cross Report
  // ====================================================================

  describe('Customer x Product Report', () => {
    it('GET /api/reports/sales/customer-product → returns data with expected fields', async () => {
      const res = await request(server)
        .get('/api/reports/sales/customer-product')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(res.body).toHaveProperty('data');
      expect(Array.isArray(res.body.data)).toBe(true);
      if (res.body.data.length > 0) {
        const row = res.body.data[0];
        expect(row).toHaveProperty('customerId');
        expect(row).toHaveProperty('productId');
        expect(row).toHaveProperty('totalQty');
        expect(row).toHaveProperty('totalSales');
      }
    });

    it('GET /api/reports/sales/customer-product → filters by date range', async () => {
      const res = await request(server)
        .get('/api/reports/sales/customer-product')
        .query({ dateFrom: '2020-01-01', dateTo: '2020-12-31' })
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(res.body).toHaveProperty('data');
      expect(Array.isArray(res.body.data)).toBe(true);
    });
  });

  // ====================================================================
  // Transfer Reports
  // ====================================================================

  describe('Transfer Report', () => {
    it('GET /api/reports/inventory/transfers → summary view returns data', async () => {
      const res = await request(server)
        .get('/api/reports/inventory/transfers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(res.body).toHaveProperty('data');
      expect(Array.isArray(res.body.data)).toBe(true);
    });

    it('GET /api/reports/inventory/transfers?view=detail → returns line items', async () => {
      const res = await request(server)
        .get('/api/reports/inventory/transfers')
        .query({ view: 'detail' })
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(res.body).toHaveProperty('data');
      expect(Array.isArray(res.body.data)).toBe(true);
    });

    it('GET /api/reports/inventory/transfers?view=by-product → returns grouped data', async () => {
      const res = await request(server)
        .get('/api/reports/inventory/transfers')
        .query({ view: 'by-product' })
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(res.body).toHaveProperty('data');
      expect(Array.isArray(res.body.data)).toBe(true);
    });

    it('GET /api/reports/inventory/transfers → filters by date range', async () => {
      const res = await request(server)
        .get('/api/reports/inventory/transfers')
        .query({ dateFrom: '2020-01-01', dateTo: '2020-12-31' })
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(res.body).toHaveProperty('data');
      expect(Array.isArray(res.body.data)).toBe(true);
    });
  });

  // ====================================================================
  // Annual P&L
  // ====================================================================

  describe('Annual P&L', () => {
    it('GET /api/reports/finance/profit-loss-annual → returns 12-month structure', async () => {
      const res = await request(server)
        .get('/api/reports/finance/profit-loss-annual')
        .query({ year: 2026 })
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(res.body).toHaveProperty('year', 2026);
      expect(res.body).toHaveProperty('months');
      expect(Array.isArray(res.body.months)).toBe(true);
      expect(res.body.months).toHaveLength(12);
    });

    it('GET /api/reports/finance/profit-loss-annual → has correct field shape', async () => {
      const res = await request(server)
        .get('/api/reports/finance/profit-loss-annual')
        .query({ year: 2026 })
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      const month = res.body.months[0];
      expect(month).toHaveProperty('month', 1);
      expect(month).toHaveProperty('sales');
      expect(month).toHaveProperty('purchases');
      expect(month).toHaveProperty('expenses');
      expect(month).toHaveProperty('grossProfit');
      expect(month).toHaveProperty('netProfit');
    });

    it('GET /api/reports/finance/profit-loss-annual → returns totals object', async () => {
      const res = await request(server)
        .get('/api/reports/finance/profit-loss-annual')
        .query({ year: 2026 })
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(res.body).toHaveProperty('totals');
      expect(res.body.totals).toHaveProperty('sales');
      expect(res.body.totals).toHaveProperty('purchases');
      expect(res.body.totals).toHaveProperty('expenses');
      expect(res.body.totals).toHaveProperty('grossProfit');
      expect(res.body.totals).toHaveProperty('netProfit');
    });

    it('GET /api/reports/finance/profit-loss-annual → requires admin role', async () => {
      await request(server)
        .get('/api/reports/finance/profit-loss-annual')
        .query({ year: 2026 })
        .set('Authorization', `Bearer ${tokens.cashierToken}`)
        .expect(403);
    });
  });

  // ====================================================================
  // Settings: new seeds
  // ====================================================================

  describe('New Settings', () => {
    it('Settings include loyalty_mode', async () => {
      const res = await request(server)
        .get('/api/settings/loyalty')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      const settings = res.body.data ?? [];
      const loyaltyMode = Array.isArray(settings)
        ? settings.find((s: any) => s.key === 'loyalty_mode')
        : undefined;
      expect(loyaltyMode).toBeDefined();
      expect(loyaltyMode.value).toBe('per_item');
    });

    it('Settings include scanner_mode', async () => {
      const res = await request(server)
        .get('/api/settings/hardware')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      const settings = res.body.data ?? [];
      const scannerMode = Array.isArray(settings)
        ? settings.find((s: any) => s.key === 'scanner_mode')
        : undefined;
      expect(scannerMode).toBeDefined();
      expect(scannerMode.value).toBe('keyboard');
    });
  });
});
