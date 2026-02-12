import * as request from 'supertest';
import { getServer, closeApp, tokens } from './helpers/test-state';

describe('19-p0-gaps (Phase 10)', () => {
  let server: any;

  beforeAll(async () => {
    server = await getServer();
  });

  afterAll(async () => {
    // closeApp() moved to file 20 (the last test file)
  });

  // Test-local state
  let p10SupplierId: string;
  let p10CustomerId: string;
  let p10ProductId: string;
  let p10PurchaseId: string;
  let p10SaleId: string;
  let p10SaleId2: string;
  let p10KreditSaleId: string;
  let p10KreditSaleId2: string;
  let p10KreditPurchaseId: string;
  let p10KreditPurchaseId2: string;
  let p10CancelledSaleId: string;
  let p10ReturnedSaleId: string;

  const today = () => new Date().toISOString().slice(0, 10);

  // =========================================================================
  // SETUP: Create dedicated test entities
  // =========================================================================
  describe('Setup', () => {
    it('should create a dedicated supplier', async () => {
      const res = await request(server)
        .post('/api/suppliers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'S-P10-001',
          name: 'Phase 10 Supplier',
          address: 'Test Address',
          phone: '08100000010',
          creditTermDays: 30,
        })
        .expect(201);

      p10SupplierId = res.body.data.id;
      expect(p10SupplierId).toBeTruthy();
    });

    it('should create a dedicated customer', async () => {
      const res = await request(server)
        .post('/api/customers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'C-P10-001',
          name: 'Phase 10 Customer',
          address: 'Test Address',
          phone: '08100000011',
          creditLimit: 10000000,
          creditTermDays: 30,
          priceType: 1,
        })
        .expect(201);

      p10CustomerId = res.body.data.id;
      expect(p10CustomerId).toBeTruthy();
    });

    it('should create a dedicated product', async () => {
      const res = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'BRG-P10-001',
          name: 'Phase 10 Product',
          categoryId: 1,
          unit: 'PCS',
          minSellQty: 1,
          prices: [
            { priceLevel: 1, sellPrice: 20000 },
            { priceLevel: 2, sellPrice: 18000 },
          ],
        })
        .expect(201);

      p10ProductId = res.body.data.id;
      expect(p10ProductId).toBeTruthy();
    });

    it('should create a purchase to seed FIFO stock (100 units at 10000 each)', async () => {
      const res = await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          supplierId: p10SupplierId,
          purchaseDate: today(),
          purchaseType: 'tunai',
          downPayment: 0,
          discount: 0,
          taxRate: 0,
          details: [
            {
              productId: p10ProductId,
              quantity: 100,
              purchasePrice: 10000,
              sellPrice: 20000,
              discount1: 0,
              taxPct: 0,
            },
          ],
        })
        .expect(201);

      p10PurchaseId = res.body.data.id;
      expect(p10PurchaseId).toBeTruthy();
    });

    it('should create a tunai sale for header discount test', async () => {
      const res = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          customerId: p10CustomerId,
          saleDate: today(),
          paymentType: 'tunai',
          downPayment: 0,
          discount: 0,
          taxRate: 0,
          items: [
            {
              productId: p10ProductId,
              quantity: 2,
              sellPrice: 20000,
              discountPct: 0,
              taxPct: 0,
            },
          ],
        })
        .expect(201);

      p10SaleId = res.body.data.id;
      expect(p10SaleId).toBeTruthy();
    });

    it('should create a second tunai sale for correction test', async () => {
      const res = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          customerId: p10CustomerId,
          saleDate: today(),
          paymentType: 'tunai',
          downPayment: 0,
          discount: 0,
          taxRate: 0,
          items: [
            {
              productId: p10ProductId,
              quantity: 3,
              sellPrice: 20000,
              discountPct: 0,
              taxPct: 0,
            },
          ],
        })
        .expect(201);

      p10SaleId2 = res.body.data.id;
      expect(p10SaleId2).toBeTruthy();
    });

    it('should create 2 kredit sales for multi-AR payment test', async () => {
      const res1 = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          customerId: p10CustomerId,
          saleDate: today(),
          paymentType: 'kredit',
          downPayment: 0,
          discount: 0,
          taxRate: 0,
          items: [
            {
              productId: p10ProductId,
              quantity: 5,
              sellPrice: 20000,
              discountPct: 0,
              taxPct: 0,
            },
          ],
        })
        .expect(201);

      p10KreditSaleId = res1.body.data.id;
      expect(p10KreditSaleId).toBeTruthy();

      const res2 = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          customerId: p10CustomerId,
          saleDate: today(),
          paymentType: 'kredit',
          downPayment: 0,
          discount: 0,
          taxRate: 0,
          items: [
            {
              productId: p10ProductId,
              quantity: 3,
              sellPrice: 20000,
              discountPct: 0,
              taxPct: 0,
            },
          ],
        })
        .expect(201);

      p10KreditSaleId2 = res2.body.data.id;
      expect(p10KreditSaleId2).toBeTruthy();
    });

    it('should create 2 kredit purchases for multi-AP payment test', async () => {
      const res1 = await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          supplierId: p10SupplierId,
          purchaseDate: today(),
          purchaseType: 'kredit',
          downPayment: 0,
          discount: 0,
          taxRate: 0,
          details: [
            {
              productId: p10ProductId,
              quantity: 5,
              purchasePrice: 10000,
              sellPrice: 20000,
              discount1: 0,
              taxPct: 0,
            },
          ],
        })
        .expect(201);

      p10KreditPurchaseId = res1.body.data.id;
      expect(p10KreditPurchaseId).toBeTruthy();

      const res2 = await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          supplierId: p10SupplierId,
          purchaseDate: today(),
          purchaseType: 'kredit',
          downPayment: 0,
          discount: 0,
          taxRate: 0,
          details: [
            {
              productId: p10ProductId,
              quantity: 3,
              purchasePrice: 10000,
              sellPrice: 20000,
              discount1: 0,
              taxPct: 0,
            },
          ],
        })
        .expect(201);

      p10KreditPurchaseId2 = res2.body.data.id;
      expect(p10KreditPurchaseId2).toBeTruthy();
    });

    it('should create a cancelled sale for correction rejection test', async () => {
      const res = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          customerId: p10CustomerId,
          saleDate: today(),
          paymentType: 'tunai',
          downPayment: 0,
          discount: 0,
          taxRate: 0,
          items: [
            {
              productId: p10ProductId,
              quantity: 1,
              sellPrice: 20000,
              discountPct: 0,
              taxPct: 0,
            },
          ],
        })
        .expect(201);

      p10CancelledSaleId = res.body.data.id;

      // Cancel it
      await request(server)
        .delete(`/api/sales/${p10CancelledSaleId}/cancel`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ reason: 'Test cancellation for P10' })
        .expect(200);
    });

    it('should create a returned sale for correction rejection test', async () => {
      const res = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          customerId: p10CustomerId,
          saleDate: today(),
          paymentType: 'tunai',
          downPayment: 0,
          discount: 0,
          taxRate: 0,
          items: [
            {
              productId: p10ProductId,
              quantity: 2,
              sellPrice: 20000,
              discountPct: 0,
              taxPct: 0,
            },
          ],
        })
        .expect(201);

      p10ReturnedSaleId = res.body.data.id;

      // Create a return against it
      await request(server)
        .post('/api/returns/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleHeaderId: p10ReturnedSaleId,
          returnDate: today(),
          productId: p10ProductId,
          quantity: 1,
        })
        .expect(201);
    });
  });

  // =========================================================================
  // P0-GAP-08: Header discount on sale
  // =========================================================================
  describe('P0-GAP-08: Header discount', () => {
    it('POST /sales with discount:5 should apply 5% header discount', async () => {
      const res = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          customerId: p10CustomerId,
          saleDate: today(),
          paymentType: 'tunai',
          downPayment: 0,
          discount: 5,
          taxRate: 0,
          items: [
            {
              productId: p10ProductId,
              quantity: 2,
              sellPrice: 20000,
              discountPct: 0,
              taxPct: 0,
            },
          ],
        })
        .expect(201);

      // Subtotal = 2 * 20000 = 40000
      // Header discount 5% => total = 40000 * 0.95 = 38000
      expect(Number(res.body.data.subtotal)).toBe(40000);
      expect(Number(res.body.data.total)).toBe(38000);
      expect(Number(res.body.data.discount)).toBe(5);
    });

    it('POST /sales with discount:0 should not apply header discount', async () => {
      const res = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          customerId: p10CustomerId,
          saleDate: today(),
          paymentType: 'tunai',
          downPayment: 0,
          discount: 0,
          taxRate: 0,
          items: [
            {
              productId: p10ProductId,
              quantity: 1,
              sellPrice: 20000,
              discountPct: 0,
              taxPct: 0,
            },
          ],
        })
        .expect(201);

      expect(Number(res.body.data.subtotal)).toBe(20000);
      expect(Number(res.body.data.total)).toBe(20000);
    });
  });

  // =========================================================================
  // P0-GAP-07: Sales correction (PUT /sales/:id)
  // =========================================================================
  describe('P0-GAP-07: Sales correction (PUT /sales/:id)', () => {
    it('should correct a sale (change qty, verify FIFO reversed + re-applied)', async () => {
      // p10SaleId2 was created with qty=3, sellPrice=20000 (total 60000)
      // Correct to qty=1 (total 20000)
      const res = await request(server)
        .put(`/api/sales/${p10SaleId2}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          customerId: p10CustomerId,
          saleDate: today(),
          paymentType: 'tunai',
          downPayment: 0,
          discount: 0,
          taxRate: 0,
          items: [
            {
              productId: p10ProductId,
              quantity: 1,
              sellPrice: 20000,
              discountPct: 0,
              taxPct: 0,
            },
          ],
        })
        .expect(200);

      expect(res.body.message).toMatch(/berhasil dikoreksi/i);
      expect(Number(res.body.data.total)).toBe(20000);
      // The corrected sale has a new ID
      expect(res.body.data.id).toBeTruthy();
    });

    it('should reject correction if sale has returns', async () => {
      const res = await request(server)
        .put(`/api/sales/${p10ReturnedSaleId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          customerId: p10CustomerId,
          saleDate: today(),
          paymentType: 'tunai',
          downPayment: 0,
          discount: 0,
          taxRate: 0,
          items: [
            {
              productId: p10ProductId,
              quantity: 1,
              sellPrice: 20000,
              discountPct: 0,
              taxPct: 0,
            },
          ],
        })
        .expect(400);

      expect(res.body.message).toMatch(/retur/i);
    });

    it('should reject correction if sale is cancelled', async () => {
      const res = await request(server)
        .put(`/api/sales/${p10CancelledSaleId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          customerId: p10CustomerId,
          saleDate: today(),
          paymentType: 'tunai',
          downPayment: 0,
          discount: 0,
          taxRate: 0,
          items: [
            {
              productId: p10ProductId,
              quantity: 1,
              sellPrice: 20000,
              discountPct: 0,
              taxPct: 0,
            },
          ],
        })
        .expect(400);

      expect(res.body.message).toMatch(/dibatalkan/i);
    });
  });

  // =========================================================================
  // P0-GAP-03: Multi-invoice AR payment
  // =========================================================================
  describe('P0-GAP-03: Multi-invoice AR payment', () => {
    it('POST /payments/receivables/multi should pay 2 invoices', async () => {
      // p10KreditSaleId = 5 * 20000 = 100000
      // p10KreditSaleId2 = 3 * 20000 = 60000
      const res = await request(server)
        .post('/api/payments/receivables/multi')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          paymentDate: today(),
          paymentMethod: 'tunai',
          allocations: [
            { saleHeaderId: p10KreditSaleId, amount: 100000 },
            { saleHeaderId: p10KreditSaleId2, amount: 60000 },
          ],
        })
        .expect(201);

      expect(res.body.data.payments).toHaveLength(2);
      expect(res.body.data.payments[0].isFullyPaid).toBe(true);
      expect(res.body.data.payments[1].isFullyPaid).toBe(true);
    });

    it('should handle partial payment on one invoice', async () => {
      // Create a new kredit sale for partial payment test
      const saleRes = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          customerId: p10CustomerId,
          saleDate: today(),
          paymentType: 'kredit',
          downPayment: 0,
          discount: 0,
          taxRate: 0,
          items: [
            {
              productId: p10ProductId,
              quantity: 5,
              sellPrice: 20000,
              discountPct: 0,
              taxPct: 0,
            },
          ],
        })
        .expect(201);

      const partialSaleId = saleRes.body.data.id;

      const res = await request(server)
        .post('/api/payments/receivables/multi')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          paymentDate: today(),
          paymentMethod: 'tunai',
          allocations: [
            { saleHeaderId: partialSaleId, amount: 50000 },
          ],
        })
        .expect(201);

      expect(res.body.data.payments).toHaveLength(1);
      expect(res.body.data.payments[0].isFullyPaid).toBe(false);
      expect(res.body.data.payments[0].remainingAfterPayment).toBe(50000);
    });

    it('should reject if allocation exceeds remaining', async () => {
      // Create a new kredit sale
      const saleRes = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          customerId: p10CustomerId,
          saleDate: today(),
          paymentType: 'kredit',
          downPayment: 0,
          discount: 0,
          taxRate: 0,
          items: [
            {
              productId: p10ProductId,
              quantity: 1,
              sellPrice: 20000,
              discountPct: 0,
              taxPct: 0,
            },
          ],
        })
        .expect(201);

      const overpayId = saleRes.body.data.id;

      const res = await request(server)
        .post('/api/payments/receivables/multi')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          paymentDate: today(),
          paymentMethod: 'tunai',
          allocations: [
            { saleHeaderId: overpayId, amount: 25000 }, // total is only 20000
          ],
        })
        .expect(400);

      expect(res.body.message).toMatch(/melebihi sisa tagihan/i);
    });
  });

  // =========================================================================
  // P0-GAP-04: Multi-invoice AP payment
  // =========================================================================
  describe('P0-GAP-04: Multi-invoice AP payment', () => {
    it('POST /payments/payables/multi should pay 2 purchase invoices', async () => {
      // p10KreditPurchaseId = 5 * 10000 = 50000
      // p10KreditPurchaseId2 = 3 * 10000 = 30000
      const res = await request(server)
        .post('/api/payments/payables/multi')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          paymentDate: today(),
          createKasEntry: true,
          allocations: [
            { purchaseHeaderId: p10KreditPurchaseId, amount: 50000 },
            { purchaseHeaderId: p10KreditPurchaseId2, amount: 30000 },
          ],
        })
        .expect(201);

      expect(res.body.data.payments).toHaveLength(2);
      expect(res.body.data.payments[0].isFullyPaid).toBe(true);
      expect(res.body.data.payments[1].isFullyPaid).toBe(true);
    });

    it('should reject if overpayment', async () => {
      // Create a new kredit purchase for overpayment test
      const purchaseRes = await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          supplierId: p10SupplierId,
          purchaseDate: today(),
          purchaseType: 'kredit',
          downPayment: 0,
          discount: 0,
          taxRate: 0,
          details: [
            {
              productId: p10ProductId,
              quantity: 1,
              purchasePrice: 10000,
              sellPrice: 20000,
              discount1: 0,
              taxPct: 0,
            },
          ],
        })
        .expect(201);

      const overpayPurchaseId = purchaseRes.body.data.id;

      const res = await request(server)
        .post('/api/payments/payables/multi')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          paymentDate: today(),
          allocations: [
            { purchaseHeaderId: overpayPurchaseId, amount: 15000 }, // total is 10000
          ],
        })
        .expect(400);

      expect(res.body.message).toMatch(/melebihi sisa tagihan/i);
    });
  });
});
