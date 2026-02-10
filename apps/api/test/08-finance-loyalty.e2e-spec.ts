import * as request from 'supertest';
import { getServer, tokens, ids } from './helpers/test-state';

describe('08-finance-loyalty.e2e-spec', () => {
  let server: any;

  beforeAll(async () => {
    server = await getServer();
  }, 30000);

  // ====================================================================
  // PHASE 4: FINANCE TESTS (cash, expenses, deposits, commissions)
  // ====================================================================
  describe('Finance (/api/finance)', () => {
    // ------------------------------------------------------------------
    // Cash Transactions (Kas Masuk / Kas Keluar)
    // ------------------------------------------------------------------
    it('POST /api/finance/cash - should create cash in transaction (201)', async () => {
      const res = await request(server)
        .post('/api/finance/cash')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          transactionDate: '2026-02-10',
          direction: 'masuk',
          amount: 500000,
          description: 'Penjualan tunai hari ini',
        })
        .expect(201);

      expect(res.body.data).toHaveProperty('transactionCode');
      expect(res.body.data.transactionCode).toMatch(/^KM-/);
      expect(res.body.data.direction).toBe('masuk');
      expect(Number(res.body.data.amount)).toBe(500000);
    });

    it('POST /api/finance/cash - should create cash out transaction (201)', async () => {
      const res = await request(server)
        .post('/api/finance/cash')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          transactionDate: '2026-02-10',
          direction: 'keluar',
          amount: 150000,
          description: 'Beli supplies',
        })
        .expect(201);

      expect(res.body.data.transactionCode).toMatch(/^KK-/);
      expect(res.body.data.direction).toBe('keluar');
    });

    it('GET /api/finance/cash - should return list with summary (balance)', async () => {
      const res = await request(server)
        .get('/api/finance/cash')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(res.body).toHaveProperty('summary');
      expect(res.body.summary).toHaveProperty('totalIn');
      expect(res.body.summary).toHaveProperty('totalOut');
      expect(res.body.summary).toHaveProperty('balance');
      expect(res.body.summary.totalIn).toBeGreaterThanOrEqual(500000);
      expect(res.body.summary.totalOut).toBeGreaterThanOrEqual(150000);
      // Balance = totalIn - totalOut
      expect(res.body.summary.balance).toBe(
        res.body.summary.totalIn - res.body.summary.totalOut,
      );
    });

    // ------------------------------------------------------------------
    // Operational Expenses
    // ------------------------------------------------------------------
    it('POST /api/finance/expenses - should create expense (201)', async () => {
      const res = await request(server)
        .post('/api/finance/expenses')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          expenseDate: '2026-02-10',
          description: 'Bayar listrik',
          amount: 250000,
          category: 'utilities',
        })
        .expect(201);

      expect(res.body.data).toHaveProperty('id');
      expect(Number(res.body.data.amount)).toBe(250000);
      expect(res.body.data.category).toBe('utilities');
    });

    it('GET /api/finance/expenses - should return paginated list', async () => {
      const res = await request(server)
        .get('/api/finance/expenses')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(res.body.meta.total).toBeGreaterThanOrEqual(1);
    });

    // ------------------------------------------------------------------
    // Cashier Deposits
    // ------------------------------------------------------------------
    it('POST /api/finance/cashier-deposits - should create deposit (201)', async () => {
      const res = await request(server)
        .post('/api/finance/cashier-deposits')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          depositDate: '2026-02-10',
          amount: 1000000,
          cashierName: 'Kasir Satu',
        })
        .expect(201);

      expect(res.body.data).toHaveProperty('referenceNo');
      expect(res.body.data.referenceNo).toMatch(/^NS-/);
      expect(Number(res.body.data.amount)).toBe(1000000);
    });

    it('POST /api/finance/cashier-deposits - cashier can create (201)', async () => {
      const res = await request(server)
        .post('/api/finance/cashier-deposits')
        .set('Authorization', `Bearer ${tokens.cashierToken}`)
        .send({
          depositDate: '2026-02-10',
          amount: 500000,
        })
        .expect(201);

      expect(res.body.data).toHaveProperty('referenceNo');
    });

    it('GET /api/finance/cashier-deposits - should return list', async () => {
      const res = await request(server)
        .get('/api/finance/cashier-deposits')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(res.body.meta.total).toBeGreaterThanOrEqual(2);
    });

    // ------------------------------------------------------------------
    // Customer Deposits
    // ------------------------------------------------------------------
    it('POST /api/finance/customer-deposits - should create deposit with credit (201)', async () => {
      const res = await request(server)
        .post('/api/finance/customer-deposits')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          depositDate: '2026-02-10',
          customerId: ids.createdCustomerId,
          creditAmount: 200000,
          source: 'Cash deposit',
        })
        .expect(201);

      expect(res.body.data).toHaveProperty('receiptNumber');
      expect(res.body.data.receiptNumber).toMatch(/^DP-/);
      expect(Number(res.body.data.creditAmount)).toBe(200000);
    });

    it('GET /api/finance/customer-deposits/:customerId - should return deposits with balance', async () => {
      // Add a debit entry too
      await request(server)
        .post('/api/finance/customer-deposits')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          depositDate: '2026-02-10',
          customerId: ids.createdCustomerId,
          debitAmount: 50000,
          notes: 'Partial withdrawal',
        })
        .expect(201);

      const res = await request(server)
        .get(`/api/finance/customer-deposits/${ids.createdCustomerId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('customer');
      expect(res.body).toHaveProperty('data');
      expect(res.body).toHaveProperty('balance');
      // balance = 200000 (credit) - 50000 (debit) = 150000
      expect(res.body.balance).toBe(150000);
    });

    it('POST /api/finance/customer-deposits - should reject zero amounts (400)', async () => {
      await request(server)
        .post('/api/finance/customer-deposits')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          depositDate: '2026-02-10',
          customerId: ids.createdCustomerId,
          creditAmount: 0,
          debitAmount: 0,
        })
        .expect(400);
    });

    // ------------------------------------------------------------------
    // Commission Payments
    // ------------------------------------------------------------------
    it('POST /api/finance/commissions - should create commission payment (201)', async () => {
      const res = await request(server)
        .post('/api/finance/commissions')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          paymentDate: '2026-02-10',
          salesmanId: ids.seededSalesmanId,
          amount: 75000,
        })
        .expect(201);

      expect(res.body.data).toHaveProperty('salesman');
      expect(res.body.data.salesman).toHaveProperty('name');
      expect(Number(res.body.data.amount)).toBe(75000);
    });

    it('GET /api/finance/commissions - should return paginated list', async () => {
      const res = await request(server)
        .get('/api/finance/commissions')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(res.body.meta.total).toBeGreaterThanOrEqual(1);
    });

    // ------------------------------------------------------------------
    // RBAC
    // ------------------------------------------------------------------
    it('POST /api/finance/cash - cashier should be forbidden (403)', async () => {
      await request(server)
        .post('/api/finance/cash')
        .set('Authorization', `Bearer ${tokens.cashierToken}`)
        .send({
          transactionDate: '2026-02-10',
          direction: 'masuk',
          amount: 100,
        })
        .expect(403);
    });
  });

  // ====================================================================
  // PHASE 4: LOYALTY — Points + Redemption
  // ====================================================================
  describe('Loyalty (/api/loyalty)', () => {
    let redemptionId: string;

    it('GET /api/loyalty/points/:customerId — get (auto-create) point balance', async () => {
      const res = await request(server)
        .get(`/api/loyalty/points/${ids.seededCustomerId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(res.body.customer).toBeDefined();
      expect(res.body.customer.id).toBe(ids.seededCustomerId);
      expect(typeof res.body.balance).toBe('number');
    });

    it('POST /api/loyalty/points/:customerId/add — add points', async () => {
      const res = await request(server)
        .post(`/api/loyalty/points/${ids.seededCustomerId}/add`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ points: 500 })
        .expect(200);
      expect(res.body.message).toContain('berhasil');
      expect(res.body.data.pointsAdded).toBe(500);
      expect(res.body.data.balance).toBeGreaterThanOrEqual(500);
    });

    it('POST /api/loyalty/points/:customerId/add — add more points', async () => {
      const res = await request(server)
        .post(`/api/loyalty/points/${ids.seededCustomerId}/add`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ points: 300 })
        .expect(200);
      expect(res.body.data.pointsAdded).toBe(300);
      expect(res.body.data.balance).toBeGreaterThanOrEqual(800);
    });

    it('POST /api/loyalty/redemptions — redeem points', async () => {
      const res = await request(server)
        .post('/api/loyalty/redemptions')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          customerId: ids.seededCustomerId,
          redemptionDate: '2026-02-10',
          pointsRedeemed: 200,
          notes: 'Tukar hadiah',
        })
        .expect(201);
      expect(res.body.message).toContain('berhasil');
      expect(res.body.data.referenceNo).toMatch(/^TP-/);
      expect(res.body.data.balanceAfter).toBeGreaterThanOrEqual(600);
      redemptionId = res.body.data.id;
    });

    it('POST /api/loyalty/redemptions — reject over-redemption', async () => {
      const res = await request(server)
        .post('/api/loyalty/redemptions')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          customerId: ids.seededCustomerId,
          redemptionDate: '2026-02-10',
          pointsRedeemed: 999999,
        })
        .expect(400);
      expect(res.body.message).toContain('tidak cukup');
    });

    it('GET /api/loyalty/redemptions — paginated list', async () => {
      const res = await request(server)
        .get('/api/loyalty/redemptions')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(res.body.data.length).toBeGreaterThanOrEqual(1);
      expect(res.body.meta).toBeDefined();
      expect(res.body.meta.total).toBeGreaterThanOrEqual(1);
    });

    it('PATCH /api/loyalty/redemptions/:id/cancel — cancel redemption', async () => {
      // Get balance before cancel
      const before = await request(server)
        .get(`/api/loyalty/points/${ids.seededCustomerId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      const balBefore = before.body.balance;

      const res = await request(server)
        .patch(`/api/loyalty/redemptions/${redemptionId}/cancel`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(res.body.message).toContain('dibatalkan');
      expect(res.body.data.isCancelled).toBe(true);

      // Verify points restored
      const after = await request(server)
        .get(`/api/loyalty/points/${ids.seededCustomerId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(after.body.balance).toBe(balBefore + 200);
    });

    it('PATCH /api/loyalty/redemptions/:id/cancel — reject re-cancel', async () => {
      const res = await request(server)
        .patch(`/api/loyalty/redemptions/${redemptionId}/cancel`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(400);
      expect(res.body.message).toContain('sudah dibatalkan');
    });

    it('RBAC — cashier can get points', async () => {
      await request(server)
        .get(`/api/loyalty/points/${ids.seededCustomerId}`)
        .set('Authorization', `Bearer ${tokens.cashierToken}`)
        .expect(200);
    });

    it('RBAC — cashier can redeem points', async () => {
      const res = await request(server)
        .post('/api/loyalty/redemptions')
        .set('Authorization', `Bearer ${tokens.cashierToken}`)
        .send({
          customerId: ids.seededCustomerId,
          redemptionDate: '2026-02-10',
          pointsRedeemed: 50,
        })
        .expect(201);
      expect(res.body.data.referenceNo).toMatch(/^TP-/);
    });

    it('RBAC — cashier forbidden to cancel redemption', async () => {
      await request(server)
        .patch(`/api/loyalty/redemptions/${redemptionId}/cancel`)
        .set('Authorization', `Bearer ${tokens.cashierToken}`)
        .expect(403);
    });
  });
});
