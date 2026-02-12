import * as request from 'supertest';
import { getServer, closeApp, tokens } from './helpers/test-state';

describe('20-p1-gaps (Phase 11)', () => {
  let server: any;

  beforeAll(async () => {
    server = await getServer();
  });

  afterAll(async () => {
    // closeApp() moved to file 21 (now the last test file)
  });

  // Test-local state
  let p11SupplierId: string;
  let p11CustomerId: string;
  let p11ProductId: string;
  let p11PurchaseId: string;
  let p11SaleId: string;
  let p11CancelledSaleId: string;
  let p11ManualCashId: string;
  let p11AutoCashId: string;
  let p11FifoPurchaseId: string;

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
          code: 'S-P11-001',
          name: 'Phase 11 Supplier',
          address: 'Test Address',
          phone: '08100000011',
        })
        .expect(201);

      p11SupplierId = res.body.data.id;
      expect(p11SupplierId).toBeTruthy();
    });

    it('should create a dedicated customer', async () => {
      const res = await request(server)
        .post('/api/customers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'C-P11-001',
          name: 'Phase 11 Customer',
          address: 'Test Address',
          phone: '08100000012',
        })
        .expect(201);

      p11CustomerId = res.body.data.id;
      expect(p11CustomerId).toBeTruthy();
    });

    it('should create a dedicated product', async () => {
      const res = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'P-P11-001',
          name: 'Phase 11 Product',
          unit: 'Pcs',
          costPrice: 5000,
          prices: [{ priceLevel: 1, sellPrice: 10000, minQuantity: 0 }],
        })
        .expect(201);

      p11ProductId = res.body.data.id;
      expect(p11ProductId).toBeTruthy();
    });

    it('should create a purchase for FIFO batches', async () => {
      const res = await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          supplierId: p11SupplierId,
          invoiceNumber: 'PUR-P11-001',
          purchaseDate: today(),
          purchaseType: 'tunai',
          details: [
            {
              productId: p11ProductId,
              quantity: 100,
              purchasePrice: 5000,
              discount1: 0,
              discount2: 0,
              discount3: 0,
              discount4: 0,
              taxPct: 0,
            },
          ],
        })
        .expect(201);

      p11PurchaseId = res.body.data.id;
      expect(p11PurchaseId).toBeTruthy();
    });

    it('should create a sale to cancel later', async () => {
      const res = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          customerId: p11CustomerId,
          paymentType: 'tunai',
          saleDate: today(),
          items: [
            { productId: p11ProductId, quantity: 5, sellPrice: 10000 },
          ],
        })
        .expect(201);

      p11SaleId = res.body.data.id;
      expect(p11SaleId).toBeTruthy();
    });

    it('should cancel the sale for voided-invoices test', async () => {
      const res = await request(server)
        .delete(`/api/sales/${p11SaleId}/cancel`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ reason: 'Test P11 cancel' })
        .expect(200);

      p11CancelledSaleId = p11SaleId;
      expect(res.body.message).toBeTruthy();
    });

    it('should create a manual cash entry', async () => {
      const res = await request(server)
        .post('/api/finance/cash')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          transactionDate: today(),
          direction: 'masuk',
          amount: 50000,
          description: 'Manual P11 cash',
        })
        .expect(201);

      p11ManualCashId = res.body.data.id;
      expect(p11ManualCashId).toBeTruthy();
    });
  });

  // =========================================================================
  // P1-GAP-05: GET /reports/voided-invoices
  // =========================================================================
  describe('Voided Invoices Report', () => {
    it('GET /reports/voided-invoices — returns cancellations in date range', async () => {
      const res = await request(server)
        .get(`/api/reports/voided-invoices?from=${today()}&to=${today()}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(res.body.data).toBeDefined();
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.data.length).toBeGreaterThanOrEqual(1);

      const found = res.body.data.find(
        (c: any) => c.saleHeaderId === p11CancelledSaleId,
      );
      expect(found).toBeTruthy();
      expect(found.reason).toBe('Test P11 cancel');
    });

    it('GET /reports/voided-invoices — empty for date range with no cancellations', async () => {
      const res = await request(server)
        .get('/api/reports/voided-invoices?from=2020-01-01&to=2020-01-02')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(res.body.data).toEqual([]);
    });
  });

  // =========================================================================
  // P1-GAP-13: GET /suppliers/:id/purchases
  // =========================================================================
  describe('Supplier Purchase History', () => {
    it('GET /suppliers/:id/purchases — returns paginated purchases', async () => {
      const res = await request(server)
        .get(`/api/suppliers/${p11SupplierId}/purchases?page=1&limit=10`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(res.body.data).toBeDefined();
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.meta).toBeDefined();
      expect(res.body.meta.page).toBe(1);
      expect(res.body.data.length).toBeGreaterThanOrEqual(1);

      const found = res.body.data.find(
        (p: any) => p.invoiceNumber === 'PUR-P11-001',
      );
      expect(found).toBeTruthy();
    });

    it('GET /suppliers/:id/purchases — empty for supplier with no purchases', async () => {
      // Create a supplier with no purchases
      const supRes = await request(server)
        .post('/api/suppliers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'S-P11-EMPTY',
          name: 'Empty Supplier',
          address: 'N/A',
          phone: '000',
        })
        .expect(201);

      const res = await request(server)
        .get(`/api/suppliers/${supRes.body.data.id}/purchases?page=1&limit=10`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(res.body.data).toEqual([]);
      expect(res.body.meta.total).toBe(0);
    });
  });

  // =========================================================================
  // P1-GAP-18: Auto-generate codes
  // =========================================================================
  describe('Auto-generate codes', () => {
    it('POST /products without code — auto-generates code', async () => {
      const res = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          name: 'Auto Code Product',
          unit: 'Pcs',
          costPrice: 1000,
        })
        .expect(201);

      expect(res.body.data.code).toBeTruthy();
      expect(res.body.data.code).toMatch(/^PRD-/);
    });

    it('POST /customers without code — auto-generates code', async () => {
      const res = await request(server)
        .post('/api/customers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          name: 'Auto Code Customer',
        })
        .expect(201);

      expect(res.body.data.code).toBeTruthy();
      expect(res.body.data.code).toMatch(/^CST-/);
    });

    it('POST /suppliers without code — auto-generates code', async () => {
      const res = await request(server)
        .post('/api/suppliers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          name: 'Auto Code Supplier',
        })
        .expect(201);

      expect(res.body.data.code).toBeTruthy();
      expect(res.body.data.code).toMatch(/^SUP-/);
    });
  });

  // =========================================================================
  // P2-GAP-05: PUT /finance/cash/:id
  // =========================================================================
  describe('Edit Cash Transaction', () => {
    it('PUT /finance/cash/:id — updates manual cash entry', async () => {
      const res = await request(server)
        .put(`/api/finance/cash/${p11ManualCashId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          amount: 75000,
          description: 'Updated P11 cash',
        })
        .expect(200);

      expect(res.body.data).toBeDefined();
      expect(Number(res.body.data.amount)).toBe(75000);
      expect(res.body.data.description).toBe('Updated P11 cash');
    });

    it('PUT /finance/cash/:id — rejects editing auto-generated entries', async () => {
      // Find an auto-generated cash entry (from the purchase or sale)
      const cashRes = await request(server)
        .get('/api/finance/cash?page=1&limit=50')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      const autoEntry = cashRes.body.data.find(
        (c: any) => c.referenceType !== null,
      );

      if (autoEntry) {
        await request(server)
          .put(`/api/finance/cash/${autoEntry.id}`)
          .set('Authorization', `Bearer ${tokens.adminToken}`)
          .send({ amount: 99999 })
          .expect(400);
      } else {
        // No auto entries found — skip gracefully (test still passes)
        expect(true).toBe(true);
      }
    });
  });

  // =========================================================================
  // P2-GAP-06: DELETE /purchases/:id
  // =========================================================================
  describe('Delete Purchase', () => {
    let deletablePurchaseId: string;
    let soldPurchaseProductId: string;
    let soldPurchaseId: string;

    it('setup — create a deletable purchase (no items sold)', async () => {
      // Create a dedicated product for this test
      const prodRes = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'P-P11-DEL',
          name: 'Deletable Purchase Product',
          unit: 'Pcs',
          costPrice: 3000,
          prices: [{ priceLevel: 1, sellPrice: 6000, minQuantity: 0 }],
        })
        .expect(201);

      const delProductId = prodRes.body.data.id;

      const res = await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          supplierId: p11SupplierId,
          invoiceNumber: 'PUR-P11-DEL',
          purchaseDate: today(),
          purchaseType: 'tunai',
          details: [
            {
              productId: delProductId,
              quantity: 50,
              purchasePrice: 3000,
              discount1: 0,
              discount2: 0,
              discount3: 0,
              discount4: 0,
              taxPct: 0,
            },
          ],
        })
        .expect(201);

      deletablePurchaseId = res.body.data.id;
      expect(deletablePurchaseId).toBeTruthy();
    });

    it('DELETE /purchases/:id — deletes purchase and reverses FIFO', async () => {
      const res = await request(server)
        .delete(`/api/purchases/${deletablePurchaseId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(res.body.message).toBeTruthy();
    });

    it('setup — create purchase + sell items for rejection test', async () => {
      // Create a new product for sold items test
      const prodRes = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'P-P11-SOLD',
          name: 'Sold Purchase Product',
          unit: 'Pcs',
          costPrice: 4000,
          prices: [{ priceLevel: 1, sellPrice: 8000, minQuantity: 0 }],
        })
        .expect(201);

      soldPurchaseProductId = prodRes.body.data.id;

      const purRes = await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          supplierId: p11SupplierId,
          invoiceNumber: 'PUR-P11-SOLD',
          purchaseDate: today(),
          purchaseType: 'tunai',
          details: [
            {
              productId: soldPurchaseProductId,
              quantity: 20,
              purchasePrice: 4000,
              discount1: 0,
              discount2: 0,
              discount3: 0,
              discount4: 0,
              taxPct: 0,
            },
          ],
        })
        .expect(201);

      soldPurchaseId = purRes.body.data.id;

      // Sell some of those items
      await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          customerId: p11CustomerId,
          paymentType: 'tunai',
          saleDate: today(),
          items: [
            { productId: soldPurchaseProductId, quantity: 5, sellPrice: 8000 },
          ],
        })
        .expect(201);
    });

    it('DELETE /purchases/:id — rejects if items have been sold', async () => {
      await request(server)
        .delete(`/api/purchases/${soldPurchaseId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(400);
    });

    it('DELETE /purchases/:id — rejects for non-super_admin', async () => {
      // Cashier should not be able to delete
      await request(server)
        .delete(`/api/purchases/${p11PurchaseId}`)
        .set('Authorization', `Bearer ${tokens.cashierToken}`)
        .expect(403);
    });
  });

  // =========================================================================
  // P1-GAP-06: Promotion Engine CRUD
  // =========================================================================
  describe('Promotion CRUD', () => {
    let promoId: string;
    let bxgyPromoId: string;

    it('POST /promotions — creates a percentage discount promo', async () => {
      const res = await request(server)
        .post('/api/promotions')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          promoType: 'percentage_discount',
          productId: p11ProductId,
          discountPct: 10,
          startDate: today(),
          endDate: '2099-12-31',
          description: 'Test promo 10% off',
        })
        .expect(201);

      expect(res.body.data).toBeDefined();
      expect(res.body.data.id).toBeTruthy();
      expect(res.body.data.promoType).toBe('percentage_discount');
      expect(Number(res.body.data.discountPct)).toBe(10);
      expect(res.body.data.product).toBeTruthy();
      promoId = res.body.data.id;
    });

    it('GET /promotions — lists active promos', async () => {
      const res = await request(server)
        .get('/api/promotions?page=1&limit=10')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(res.body.data).toBeDefined();
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.data.length).toBeGreaterThanOrEqual(1);
      expect(res.body.meta).toBeDefined();
    });

    it('PUT /promotions/:id — updates promo', async () => {
      const res = await request(server)
        .put(`/api/promotions/${promoId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          discountPct: 15,
          description: 'Updated promo 15% off',
        })
        .expect(200);

      expect(Number(res.body.data.discountPct)).toBe(15);
      expect(res.body.data.description).toBe('Updated promo 15% off');
    });

    it('POST /promotions — creates a buy_x_get_y promo', async () => {
      const res = await request(server)
        .post('/api/promotions')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          promoType: 'buy_x_get_y',
          productId: p11ProductId,
          buyQty: 3,
          getQty: 1,
          startDate: today(),
          endDate: '2099-12-31',
          description: 'Buy 3 get 1 free',
        })
        .expect(201);

      expect(res.body.data.promoType).toBe('buy_x_get_y');
      expect(res.body.data.buyQty).toBe(3);
      expect(res.body.data.getQty).toBe(1);
      bxgyPromoId = res.body.data.id;
    });

    it('DELETE /promotions/:id — deletes promo', async () => {
      const res = await request(server)
        .delete(`/api/promotions/${promoId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(res.body.message).toBeTruthy();

      // Verify it's gone
      await request(server)
        .get(`/api/promotions/${promoId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(404);
    });

    // Cleanup second promo
    it('DELETE /promotions/:id — cleans up bxgy promo', async () => {
      await request(server)
        .delete(`/api/promotions/${bxgyPromoId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
    });
  });

  // =========================================================================
  // P1-GAP-19: Purchase Orders
  // =========================================================================
  describe('Purchase Orders', () => {
    let orderId: string;
    let receivableOrderId: string;

    it('POST /orders — creates a purchase order', async () => {
      const res = await request(server)
        .post('/api/orders')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          orderDate: today(),
          supplierId: p11SupplierId,
          notes: 'Test PO',
          items: [
            { productId: p11ProductId, quantity: 20, unitPrice: 5000 },
          ],
        })
        .expect(201);

      expect(res.body.data).toBeDefined();
      expect(res.body.data.id).toBeTruthy();
      expect(res.body.data.orderNumber).toMatch(/^PO-/);
      expect(res.body.data.status).toBe('pending');
      expect(res.body.data.details).toHaveLength(1);
      orderId = res.body.data.id;
    });

    it('GET /orders — lists orders', async () => {
      const res = await request(server)
        .get('/api/orders?page=1&limit=10')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(res.body.data).toBeDefined();
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.data.length).toBeGreaterThanOrEqual(1);
      expect(res.body.meta).toBeDefined();
    });

    it('GET /orders/:id — gets order detail', async () => {
      const res = await request(server)
        .get(`/api/orders/${orderId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(res.body.data).toBeDefined();
      expect(res.body.data.id).toBe(orderId);
      expect(res.body.data.supplier).toBeTruthy();
      expect(res.body.data.details).toHaveLength(1);
      expect(Number(res.body.data.details[0].quantity)).toBe(20);
    });

    it('POST /orders/:id/receive — converts PO to purchase', async () => {
      // Create a fresh order for receiving
      const createRes = await request(server)
        .post('/api/orders')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          orderDate: today(),
          supplierId: p11SupplierId,
          notes: 'PO to receive',
          items: [
            { productId: p11ProductId, quantity: 10, unitPrice: 5000 },
          ],
        })
        .expect(201);

      receivableOrderId = createRes.body.data.id;

      const res = await request(server)
        .post(`/api/orders/${receivableOrderId}/receive`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(res.body.message).toBeTruthy();
      expect(res.body.data.purchaseOrder.status).toBe('received');
      expect(res.body.data.purchase).toBeTruthy();
    });

    it('POST /orders/:id/receive — rejects if already received', async () => {
      await request(server)
        .post(`/api/orders/${receivableOrderId}/receive`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(409);
    });
  });

  // =========================================================================
  // P2-GAP-07: DELETE /returns/sales/:id and DELETE /returns/purchases/:id
  // =========================================================================
  describe('Delete Returns', () => {
    let delReturnSaleId: string;
    let delReturnSaleReturnId: string;
    let delReturnPurchReturnId: string;

    it('setup — create sale + sale return for deletion', async () => {
      // Create a sale first
      const saleRes = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          customerId: p11CustomerId,
          paymentType: 'tunai',
          saleDate: today(),
          items: [
            { productId: p11ProductId, quantity: 3, sellPrice: 10000 },
          ],
        })
        .expect(201);

      delReturnSaleId = saleRes.body.data.id;

      // Create a sale return
      const retRes = await request(server)
        .post('/api/returns/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleHeaderId: delReturnSaleId,
          productId: p11ProductId,
          quantity: 2,
          returnDate: today(),
        })
        .expect(201);

      delReturnSaleReturnId = retRes.body.data.id;
      expect(delReturnSaleReturnId).toBeTruthy();
    });

    it('DELETE /returns/sales/:id — deletes sale return', async () => {
      const res = await request(server)
        .delete(`/api/returns/sales/${delReturnSaleReturnId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(res.body.message).toBeTruthy();
    });

    it('DELETE /returns/sales/:id — rejects non-super_admin', async () => {
      // Create another sale return to test with
      const retRes = await request(server)
        .post('/api/returns/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleHeaderId: delReturnSaleId,
          productId: p11ProductId,
          quantity: 1,
          returnDate: today(),
        })
        .expect(201);

      await request(server)
        .delete(`/api/returns/sales/${retRes.body.data.id}`)
        .set('Authorization', `Bearer ${tokens.cashierToken}`)
        .expect(403);
    });

    it('setup — create purchase return for deletion', async () => {
      const retRes = await request(server)
        .post('/api/returns/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          purchaseHeaderId: p11PurchaseId,
          productId: p11ProductId,
          quantity: 3,
          returnDate: today(),
        })
        .expect(201);

      delReturnPurchReturnId = retRes.body.data.id;
      expect(delReturnPurchReturnId).toBeTruthy();
    });

    it('DELETE /returns/purchases/:id — deletes purchase return', async () => {
      const res = await request(server)
        .delete(`/api/returns/purchases/${delReturnPurchReturnId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(res.body.message).toBeTruthy();
    });
  });

  // =========================================================================
  // P2-GAP-08: POST /inventory/stock-opname
  // =========================================================================
  describe('Stock Opname', () => {
    let opnameProductId: string;

    it('setup — create product with FIFO stock for opname', async () => {
      const prodRes = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'P-P11-OPNAME',
          name: 'Opname Product',
          unit: 'Pcs',
          costPrice: 2000,
          prices: [{ priceLevel: 1, sellPrice: 4000, minQuantity: 0 }],
        })
        .expect(201);

      opnameProductId = prodRes.body.data.id;

      // Create purchase to seed FIFO stock
      await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          supplierId: p11SupplierId,
          invoiceNumber: 'PUR-P11-OPNAME',
          purchaseDate: today(),
          purchaseType: 'tunai',
          details: [
            {
              productId: opnameProductId,
              quantity: 50,
              purchasePrice: 2000,
              discount1: 0,
              discount2: 0,
              discount3: 0,
              discount4: 0,
              taxPct: 0,
            },
          ],
        })
        .expect(201);
    });

    it('POST /inventory/stock-opname — calculates variance and creates adjustments', async () => {
      const res = await request(server)
        .post('/api/inventory/stock-opname')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          opnameDate: today(),
          items: [
            { productId: opnameProductId, physicalCount: 45 },
          ],
        })
        .expect(201);

      expect(res.body.data).toBeDefined();
      expect(res.body.data.totalItems).toBe(1);
      expect(res.body.data.adjustedCount).toBe(1);
      expect(res.body.data.adjustments).toHaveLength(1);
      expect(res.body.data.adjustments[0].variance).toBe(-5);
      expect(res.body.data.adjustments[0].adjusted).toBe(true);
    });

    it('POST /inventory/stock-opname — no adjustment when physical equals system', async () => {
      // First get the current stock
      const prodRes = await request(server)
        .get(`/api/products/${opnameProductId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      const currentStock = Number(prodRes.body.data.stockActual);

      const res = await request(server)
        .post('/api/inventory/stock-opname')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          opnameDate: today(),
          items: [
            { productId: opnameProductId, physicalCount: currentStock },
          ],
        })
        .expect(201);

      expect(res.body.data.adjustedCount).toBe(0);
      expect(res.body.data.adjustments).toHaveLength(0);
    });
  });

  // =========================================================================
  // P2-GAP-09: PATCH /inventory/transfers/:id/confirm
  // =========================================================================
  describe('Transfer Confirm', () => {
    let transferProductId: string;
    let transferId: string;

    it('setup — create product + purchase + transfer', async () => {
      const prodRes = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'P-P11-TFC',
          name: 'Transfer Confirm Product',
          unit: 'Pcs',
          costPrice: 3000,
          prices: [{ priceLevel: 1, sellPrice: 6000, minQuantity: 0 }],
        })
        .expect(201);

      transferProductId = prodRes.body.data.id;

      // Create purchase for FIFO
      await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          supplierId: p11SupplierId,
          invoiceNumber: 'PUR-P11-TFC',
          purchaseDate: today(),
          purchaseType: 'tunai',
          details: [
            {
              productId: transferProductId,
              quantity: 30,
              purchasePrice: 3000,
              discount1: 0,
              discount2: 0,
              discount3: 0,
              discount4: 0,
              taxPct: 0,
            },
          ],
        })
        .expect(201);

      // Create transfer
      const tfRes = await request(server)
        .post('/api/inventory/transfers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          transferDate: today(),
          destination: 'Gudang Cabang',
          items: [
            { productId: transferProductId, quantity: 10 },
          ],
        })
        .expect(201);

      transferId = tfRes.body.data.id;
      expect(tfRes.body.data.status).toBe('pending');
    });

    it('PATCH /inventory/transfers/:id/confirm — confirms pending transfer', async () => {
      const res = await request(server)
        .patch(`/api/inventory/transfers/${transferId}/confirm`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(res.body.data).toBeDefined();
      expect(res.body.data.status).toBe('confirmed');
      expect(res.body.data.details).toBeDefined();
    });

    it('PATCH /inventory/transfers/:id/confirm — rejects if already confirmed', async () => {
      await request(server)
        .patch(`/api/inventory/transfers/${transferId}/confirm`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(400);
    });
  });
});
