import * as request from 'supertest';
import { getServer, tokens, ids } from './helpers/test-state';

describe('07-payments.e2e-spec', () => {
  let server: any;

  beforeAll(async () => {
    server = await getServer();
  }, 30000);

  // ====================================================================
  // PHASE 4: PAYMENTS TESTS (AR + AP payments)
  // ====================================================================
  describe('Payments (/api/payments)', () => {
    let kreditSaleId: string;
    let kreditSaleTotal: number;
    let kreditPurchaseId: string;
    let kreditPurchaseTotal: number;
    let paymentCustomerId: string;
    let paymentSupplierId: string;

    // Create kredit transactions specifically for payment testing
    beforeAll(async () => {
      // Create a dedicated customer for payment tests
      const custRes = await request(server)
        .post('/api/customers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'E2E-PAY',
          name: 'Payment Test Customer',
          creditLimit: 5000000,
          outstandingAr: 0,
          priceType: 1,
        })
        .expect(201);
      paymentCustomerId = custRes.body.data.id;

      // Use seeded supplier (PT Indofood — active)
      paymentSupplierId = ids.seededSupplierId;

      // Create a kredit sale (will have belum_lunas status)
      const saleRes = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleDate: '2026-02-10',
          paymentType: 'kredit',
          customerId: paymentCustomerId,
          dueDate: '2026-03-10',
          items: [
            { productId: ids.seededProductId, sellPrice: 3500, quantity: 20 },
          ],
        })
        .expect(201);
      kreditSaleId = saleRes.body.data.id;
      kreditSaleTotal = Number(saleRes.body.data.total);

      // Create a kredit purchase (belum_lunas)
      const purchRes = await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          invoiceNumber: 'PB-PAY-TEST-001',
          purchaseDate: '2026-02-10',
          supplierId: paymentSupplierId,
          purchaseType: 'kredit',
          dueDate: '2026-03-10',
          details: [
            { productId: ids.seededProductId, purchasePrice: 2500, quantity: 40 },
          ],
        })
        .expect(201);
      kreditPurchaseId = purchRes.body.data.id;
      kreditPurchaseTotal = Number(purchRes.body.data.total);
    });

    // ------------------------------------------------------------------
    // AR — Receivable Payments (Piutang)
    // ------------------------------------------------------------------
    it('POST /api/payments/receivables - partial payment keeps belum_lunas (201)', async () => {
      const arBefore = await request(server)
        .get(`/api/customers/${paymentCustomerId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      const arBeforeVal = Number(arBefore.body.outstandingAr);

      const partialAmount = Math.floor(kreditSaleTotal / 2);
      const res = await request(server)
        .post('/api/payments/receivables')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleHeaderId: kreditSaleId,
          paymentDate: '2026-02-10',
          amount: partialAmount,
          paymentMethod: 'transfer',
        })
        .expect(201);

      expect(res.body.data).toHaveProperty('receiptNumber');
      expect(res.body.data.receiptNumber).toMatch(/^KP-/);
      expect(res.body.data.isFullyPaid).toBe(false);
      expect(res.body.data.remainingAfterPayment).toBe(kreditSaleTotal - partialAmount);

      // Sale should still be belum_lunas
      const saleRes = await request(server)
        .get(`/api/sales/${kreditSaleId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(saleRes.body.data.settlement).toBe('belum_lunas');

      // Customer AR should have decreased
      const arAfter = await request(server)
        .get(`/api/customers/${paymentCustomerId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(Number(arAfter.body.outstandingAr)).toBe(arBeforeVal - partialAmount);
    });

    it('POST /api/payments/receivables - full remaining payment sets lunas (201)', async () => {
      // Pay the remaining amount
      const remaining = Math.ceil(kreditSaleTotal / 2); // other half
      const res = await request(server)
        .post('/api/payments/receivables')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleHeaderId: kreditSaleId,
          paymentDate: '2026-02-10',
          amount: remaining,
        })
        .expect(201);

      expect(res.body.data.isFullyPaid).toBe(true);
      expect(res.body.data.remainingAfterPayment).toBe(0);
      expect(res.body.message).toContain('LUNAS');

      // Sale settlement should now be lunas
      const saleRes = await request(server)
        .get(`/api/sales/${kreditSaleId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(saleRes.body.data.settlement).toBe('lunas');
    });

    it('POST /api/payments/receivables - should reject payment on lunas invoice (400)', async () => {
      await request(server)
        .post('/api/payments/receivables')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleHeaderId: kreditSaleId,
          paymentDate: '2026-02-10',
          amount: 1000,
        })
        .expect(400);
    });

    it('POST /api/payments/receivables - should reject overpayment (400)', async () => {
      // Create another kredit sale for overpayment test
      const saleRes = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleDate: '2026-02-10',
          paymentType: 'kredit',
          customerId: paymentCustomerId,
          dueDate: '2026-03-10',
          items: [
            { productId: ids.seededProductId, sellPrice: 3500, quantity: 5 },
          ],
        })
        .expect(201);

      const total = Number(saleRes.body.data.total);

      const res = await request(server)
        .post('/api/payments/receivables')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleHeaderId: saleRes.body.data.id,
          paymentDate: '2026-02-10',
          amount: total + 1,
        })
        .expect(400);

      expect(res.body.message).toContain('melebihi');
    });

    it('POST /api/payments/receivables - should reject for non-existent invoice (404)', async () => {
      const fakeUuid = 'a0000000-0000-4000-a000-000000000000';
      await request(server)
        .post('/api/payments/receivables')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleHeaderId: fakeUuid,
          paymentDate: '2026-02-10',
          amount: 1000,
        })
        .expect(404);
    });

    it('GET /api/payments/receivables - should return paginated list', async () => {
      const res = await request(server)
        .get('/api/payments/receivables')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(res.body).toHaveProperty('meta');
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.meta.total).toBeGreaterThanOrEqual(2);
      if (res.body.data.length > 0) {
        expect(res.body.data[0]).toHaveProperty('receiptNumber');
        expect(res.body.data[0]).toHaveProperty('saleHeader');
      }
    });

    it('GET /api/payments/receivables/outstanding - should return outstanding sale invoices', async () => {
      const res = await request(server)
        .get('/api/payments/receivables/outstanding')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(Array.isArray(res.body.data)).toBe(true);
      // Each invoice should have outstanding amount
      if (res.body.data.length > 0) {
        expect(res.body.data[0]).toHaveProperty('outstanding');
        expect(res.body.data[0]).toHaveProperty('invoiceNumber');
        expect(res.body.data[0].settlement).toBe('belum_lunas');
      }
    });

    // ------------------------------------------------------------------
    // AP — Payable Payments (Hutang)
    // ------------------------------------------------------------------
    it('POST /api/payments/payables - partial payment keeps belum_lunas (201)', async () => {
      const supBefore = await request(server)
        .get(`/api/suppliers/${paymentSupplierId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      const apBeforeVal = Number(supBefore.body.outstandingAp);

      const partialAmount = Math.floor(kreditPurchaseTotal / 3);
      const res = await request(server)
        .post('/api/payments/payables')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          purchaseHeaderId: kreditPurchaseId,
          paymentDate: '2026-02-10',
          amount: partialAmount,
        })
        .expect(201);

      expect(res.body.data).toHaveProperty('receiptNumber');
      expect(res.body.data.receiptNumber).toMatch(/^KH-/);
      expect(res.body.data.isFullyPaid).toBe(false);

      // Purchase should still be belum_lunas
      const purchRes = await request(server)
        .get(`/api/purchases/${kreditPurchaseId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(purchRes.body.data.settlement).toBe('belum_lunas');

      // Supplier AP should have decreased
      const supAfter = await request(server)
        .get(`/api/suppliers/${paymentSupplierId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(Number(supAfter.body.outstandingAp)).toBe(apBeforeVal - partialAmount);
    });

    it('POST /api/payments/payables - full remaining payment sets lunas (201)', async () => {
      // Calculate remaining from the partial payment above
      const partialAmount = Math.floor(kreditPurchaseTotal / 3);
      const remaining = kreditPurchaseTotal - partialAmount;

      const res = await request(server)
        .post('/api/payments/payables')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          purchaseHeaderId: kreditPurchaseId,
          paymentDate: '2026-02-10',
          amount: remaining,
        })
        .expect(201);

      expect(res.body.data.isFullyPaid).toBe(true);
      expect(res.body.message).toContain('LUNAS');

      // Purchase settlement should now be lunas
      const purchRes = await request(server)
        .get(`/api/purchases/${kreditPurchaseId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(purchRes.body.data.settlement).toBe('lunas');
    });

    it('POST /api/payments/payables - should reject payment on lunas invoice (400)', async () => {
      await request(server)
        .post('/api/payments/payables')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          purchaseHeaderId: kreditPurchaseId,
          paymentDate: '2026-02-10',
          amount: 1000,
        })
        .expect(400);
    });

    it('GET /api/payments/payables - should return paginated list', async () => {
      const res = await request(server)
        .get('/api/payments/payables')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(res.body).toHaveProperty('meta');
      expect(res.body.meta.total).toBeGreaterThanOrEqual(2);
    });

    it('GET /api/payments/payables/outstanding - should return outstanding purchase invoices', async () => {
      const res = await request(server)
        .get('/api/payments/payables/outstanding')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(Array.isArray(res.body.data)).toBe(true);
      if (res.body.data.length > 0) {
        expect(res.body.data[0]).toHaveProperty('outstanding');
        expect(res.body.data[0]).toHaveProperty('invoiceNumber');
      }
    });

    // ------------------------------------------------------------------
    // RBAC
    // ------------------------------------------------------------------
    it('POST /api/payments/payables - cashier should be forbidden (403)', async () => {
      await request(server)
        .post('/api/payments/payables')
        .set('Authorization', `Bearer ${tokens.cashierToken}`)
        .send({
          purchaseHeaderId: kreditPurchaseId,
          paymentDate: '2026-02-10',
          amount: 1000,
        })
        .expect(403);
    });

    it('POST /api/payments/receivables - cashier should have access (201 or 400)', async () => {
      // Cashier can make AR payments — create a fresh kredit sale for cashier test
      const saleRes = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.cashierToken}`)
        .send({
          saleDate: '2026-02-10',
          paymentType: 'kredit',
          customerId: paymentCustomerId,
          dueDate: '2026-03-10',
          items: [
            { productId: ids.seededProductId, sellPrice: 3500, quantity: 2 },
          ],
        })
        .expect(201);

      const res = await request(server)
        .post('/api/payments/receivables')
        .set('Authorization', `Bearer ${tokens.cashierToken}`)
        .send({
          saleHeaderId: saleRes.body.data.id,
          paymentDate: '2026-02-10',
          amount: Number(saleRes.body.data.total),
        })
        .expect(201);

      expect(res.body.data.isFullyPaid).toBe(true);
    });
  });

  // ====================================================================
  // PHASE 4: GIRO TESTS (receivable + payable giros)
  // ====================================================================
  describe('Giros (/api/payments/giros)', () => {
    let receivableGiroId: string;
    let payableGiroId: string;
    let giroCustomerId: string;
    let giroSaleId: string;

    beforeAll(async () => {
      // Create a customer for giro tests
      const custRes = await request(server)
        .post('/api/customers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'E2E-GIRO',
          name: 'Giro Test Customer',
          creditLimit: 5000000,
          priceType: 1,
        })
        .expect(201);
      giroCustomerId = custRes.body.data.id;

      // Create a kredit sale so that SUM-based AR recalculation sees actual invoices
      // This creates AR = 200000 (total) - 0 (DP) = 200000
      const saleRes = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleDate: '2026-01-15',
          paymentType: 'kredit',
          customerId: giroCustomerId,
          items: [
            {
              productId: ids.seededProductId,
              quantity: 2,
              sellPrice: 100000,
            },
          ],
        })
        .expect(201);
      giroSaleId = saleRes.body.data.id;
    });

    // ------------------------------------------------------------------
    // Receivable Giro (piutang)
    // ------------------------------------------------------------------
    it('POST /api/payments/giros/receivables - should create receivable giro (201)', async () => {
      const res = await request(server)
        .post('/api/payments/giros/receivables')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          giroNumber: 'GR-001',
          customerId: giroCustomerId,
          saleHeaderId: giroSaleId,
          amount: 100000,
          dueDate: '2026-03-15',
          recipient: 'Toko ABC',
          notes: 'Giro piutang test',
        })
        .expect(201);

      expect(res.body.data).toHaveProperty('id');
      expect(res.body.data.giroNumber).toBe('GR-001');
      expect(res.body.data.status).toBe('belum_cair');
      expect(Number(res.body.data.amount)).toBe(100000);
      expect(res.body.data.customer).toHaveProperty('name', 'Giro Test Customer');
      receivableGiroId = res.body.data.id;
    });

    it('PATCH /api/payments/giros/receivables/:id/clear - should clear giro and reduce AR (200)', async () => {
      const arBefore = await request(server)
        .get(`/api/customers/${giroCustomerId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      const arBeforeVal = Number(arBefore.body.outstandingAr);

      const res = await request(server)
        .patch(`/api/payments/giros/receivables/${receivableGiroId}/clear`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(res.body.data.status).toBe('cair');
      expect(res.body.data).toHaveProperty('receivedDate');

      // A1: SUM-based AR — after giro clear (100000) on a 200000 invoice,
      // totalPaid becomes 100000, remaining = 100000 → still belum_lunas → AR = 100000
      const arAfter = await request(server)
        .get(`/api/customers/${giroCustomerId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(Number(arAfter.body.outstandingAr)).toBe(arBeforeVal - 100000);
    });

    it('PATCH /api/payments/giros/receivables/:id/clear - should reject already cleared giro (400)', async () => {
      const res = await request(server)
        .patch(`/api/payments/giros/receivables/${receivableGiroId}/clear`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(400);

      expect(res.body.message).toContain('tidak bisa dicairkan');
    });

    it('POST + PATCH bounce - should bounce a giro (200)', async () => {
      // Create another giro, then bounce it
      const createRes = await request(server)
        .post('/api/payments/giros/receivables')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          giroNumber: 'GR-002-BOUNCE',
          customerId: giroCustomerId,
          amount: 50000,
          dueDate: '2026-04-01',
        })
        .expect(201);

      const bounceRes = await request(server)
        .patch(`/api/payments/giros/receivables/${createRes.body.data.id}/bounce`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(bounceRes.body.data.status).toBe('tolak');

      // Bounced giro cannot be cleared
      await request(server)
        .patch(`/api/payments/giros/receivables/${createRes.body.data.id}/clear`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(400);
    });

    it('GET /api/payments/giros/receivables - should return paginated list with status filter', async () => {
      const res = await request(server)
        .get('/api/payments/giros/receivables?status=cair')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(res.body).toHaveProperty('meta');
      expect(Array.isArray(res.body.data)).toBe(true);
      res.body.data.forEach((g: { status: string }) => {
        expect(g.status).toBe('cair');
      });
    });

    // ------------------------------------------------------------------
    // Payable Giro (hutang)
    // ------------------------------------------------------------------
    let giroKreditPurchaseId: string;
    let giroSupplierId: string;

    it('POST /api/payments/giros/payables - should create payable giro (201)', async () => {
      // Create a dedicated supplier for giro payable tests
      const supRes = await request(server)
        .post('/api/suppliers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ code: 'GP-SUP', name: 'Giro Payable Supplier' })
        .expect(201);
      giroSupplierId = supRes.body.data.id;

      // Create a kredit purchase so SUM-based AP recalculation works
      const purRes = await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          invoiceNumber: 'PB-GIRO-PAY-001',
          purchaseDate: '2026-01-15',
          supplierId: giroSupplierId,
          purchaseType: 'kredit',
          details: [
            {
              productId: ids.seededProductId,
              purchasePrice: 6000,
              quantity: 50,
            },
          ],
        })
        .expect(201);
      giroKreditPurchaseId = purRes.body.data.id;

      const res = await request(server)
        .post('/api/payments/giros/payables')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          giroNumber: 'GP-001',
          supplierId: giroSupplierId,
          purchaseHeaderId: giroKreditPurchaseId,
          amount: 200000,
          dueDate: '2026-03-20',
          payer: 'Toko Kita',
        })
        .expect(201);

      expect(res.body.data.giroNumber).toBe('GP-001');
      expect(res.body.data.status).toBe('belum_cair');
      expect(Number(res.body.data.amount)).toBe(200000);
      payableGiroId = res.body.data.id;
    });

    it('PATCH /api/payments/giros/payables/:id/clear - should clear giro and reduce AP (200)', async () => {
      const supBefore = await request(server)
        .get(`/api/suppliers/${giroSupplierId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      const apBeforeVal = Number(supBefore.body.outstandingAp);

      const res = await request(server)
        .patch(`/api/payments/giros/payables/${payableGiroId}/clear`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(res.body.data.status).toBe('cair');

      // A2: SUM-based AP — kredit purchase total=300000, after giro clear 200000,
      // the purchase may flip to lunas or remain belum_lunas, AP recalculated from SUM
      const supAfter = await request(server)
        .get(`/api/suppliers/${giroSupplierId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(Number(supAfter.body.outstandingAp)).toBe(apBeforeVal - 200000);
    });

    it('GET /api/payments/giros/payables - should return paginated list', async () => {
      const res = await request(server)
        .get('/api/payments/giros/payables')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(res.body.meta.total).toBeGreaterThanOrEqual(1);
    });

    // RBAC
    it('POST /api/payments/giros/receivables - cashier should be forbidden (403)', async () => {
      await request(server)
        .post('/api/payments/giros/receivables')
        .set('Authorization', `Bearer ${tokens.cashierToken}`)
        .send({
          giroNumber: 'GR-FORBIDDEN',
          customerId: giroCustomerId,
          amount: 10000,
          dueDate: '2026-04-01',
        })
        .expect(403);
    });
  });
});
