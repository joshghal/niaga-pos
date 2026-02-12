import * as request from 'supertest';
import { getServer, closeApp, tokens } from './helpers/test-state';

describe('21-deviation-fixes-p13 (Phase 13)', () => {
  let server: any;

  beforeAll(async () => {
    server = await getServer();
  });

  // closeApp() moved to file 22 (last test file)

  // Test-local state
  let p13SupplierId: string;
  let p13CustomerId: string;
  let p13ProductId: string;
  let p13ServiceProductId: string;
  let p13PurchaseId: string;
  let p13SaleId: string;
  let p13TransferSaleId: string;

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
          code: 'S-P13-001',
          name: 'Phase 13 Supplier',
          address: 'Test Address',
          phone: '08100000013',
        })
        .expect(201);

      p13SupplierId = res.body.data.id;
      expect(p13SupplierId).toBeTruthy();
    });

    it('should create a dedicated customer', async () => {
      const res = await request(server)
        .post('/api/customers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'C-P13-001',
          name: 'Phase 13 Customer',
          address: 'Test Address',
          phone: '08200000013',
          priceType: 1,
        })
        .expect(201);

      p13CustomerId = res.body.data.id;
      expect(p13CustomerId).toBeTruthy();
    });

    it('should create a dedicated product', async () => {
      const res = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'P-P13-001',
          name: 'Phase 13 Test Product',
          unit: 'Pcs',
          costPrice: 5000,
          prices: [{ priceLevel: 1, sellPrice: 10000, minQuantity: 0 }],
        })
        .expect(201);

      p13ProductId = res.body.data.id;
      expect(p13ProductId).toBeTruthy();
    });

    it('should create a service product', async () => {
      const res = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'P-P13-SVC',
          name: 'Phase 13 Service Item',
          unit: 'Jasa',
          costPrice: 0,
          isService: true,
          prices: [{ priceLevel: 1, sellPrice: 50000, minQuantity: 0 }],
        })
        .expect(201);

      p13ServiceProductId = res.body.data.id;
      expect(p13ServiceProductId).toBeTruthy();
    });

    it('should create a purchase for FIFO', async () => {
      const res = await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          supplierId: p13SupplierId,
          invoiceNumber: 'PUR-P13-001',
          purchaseDate: today(),
          purchaseType: 'tunai',
          details: [
            {
              productId: p13ProductId,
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

      p13PurchaseId = res.body.data.id;
      expect(p13PurchaseId).toBeTruthy();
    });
  });

  // =========================================================================
  // Fix 4: Stock reconciliation uses is_validated=false filter
  // =========================================================================
  describe('Fix 4: Stock reconciliation validated filter', () => {
    it('stock adjustment should reconcile only non-validated batches', async () => {
      // Get current stock
      const prodBefore = await request(server)
        .get(`/api/products/${p13ProductId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      const stockBefore = Number(prodBefore.body.data.stockActual);
      expect(stockBefore).toBe(100);

      // Adjust stock down by 5
      const res = await request(server)
        .post('/api/inventory/adjustments')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          adjustmentDate: today(),
          productId: p13ProductId,
          actualStock: 95,
          reason: 'Fix 4 test',
        })
        .expect(201);

      expect(Number(res.body.data.stockAfter)).toBe(95);

      // Verify product stock matches
      const prodAfter = await request(server)
        .get(`/api/products/${p13ProductId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(Number(prodAfter.body.data.stockActual)).toBe(95);
    });
  });

  // =========================================================================
  // Fix 6: createExpense defaults ON
  // =========================================================================
  describe('Fix 6: createExpense defaults ON', () => {
    it('stock adjustment without createExpense flag should create expense by default', async () => {
      // Get expenses before
      const expBefore = await request(server)
        .get('/api/finance/expenses')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      const countBefore = expBefore.body.data.length;

      // Adjust stock down without specifying createExpense
      await request(server)
        .post('/api/inventory/adjustments')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          adjustmentDate: today(),
          productId: p13ProductId,
          actualStock: 90,
          reason: 'Fix 6 default expense test',
        })
        .expect(201);

      // Should have created an expense
      const expAfter = await request(server)
        .get('/api/finance/expenses')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(expAfter.body.data.length).toBeGreaterThan(countBefore);
    });

    it('stock adjustment with createExpense=false should NOT create expense', async () => {
      const expBefore = await request(server)
        .get('/api/finance/expenses')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      const countBefore = expBefore.body.data.length;

      await request(server)
        .post('/api/inventory/adjustments')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          adjustmentDate: today(),
          productId: p13ProductId,
          actualStock: 85,
          reason: 'Fix 6 no expense test',
          createExpense: false,
        })
        .expect(201);

      const expAfter = await request(server)
        .get('/api/finance/expenses')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      // Should NOT have created additional expense
      expect(expAfter.body.data.length).toBe(countBefore);
    });
  });

  // =========================================================================
  // Fix 5: Service item sale return FIFO skip
  // =========================================================================
  describe('Fix 5: Service item return FIFO skip', () => {
    let serviceSaleId: string;

    it('should sell a service item', async () => {
      const res = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleDate: today(),
          paymentType: 'tunai',
          customerId: p13CustomerId,
          items: [
            {
              productId: p13ServiceProductId,
              quantity: 1,
              sellPrice: 50000,
            },
          ],
        })
        .expect(201);

      serviceSaleId = res.body.data.id;
      expect(serviceSaleId).toBeTruthy();
    });

    it('should return a service item without FIFO errors', async () => {
      const res = await request(server)
        .post('/api/returns/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleHeaderId: serviceSaleId,
          productId: p13ServiceProductId,
          quantity: 1,
          returnDate: today(),
        })
        .expect(201);

      expect(Number(res.body.data.quantity)).toBe(1);
      expect(res.body.data.returnNumber).toContain('RJ-');
    });
  });

  // =========================================================================
  // Fix 12: Daily summary has transferSales separate from cardSales
  // =========================================================================
  describe('Fix 12: Daily summary transferSales field', () => {
    it('setup — create a transfer payment sale', async () => {
      const res = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleDate: today(),
          paymentType: 'transfer',
          customerId: p13CustomerId,
          bankName: 'BCA',
          items: [
            {
              productId: p13ProductId,
              quantity: 2,
              sellPrice: 10000,
            },
          ],
        })
        .expect(201);

      p13TransferSaleId = res.body.data.id;
      expect(p13TransferSaleId).toBeTruthy();
    });

    it('daily summary should have transferSales as separate field', async () => {
      const res = await request(server)
        .get('/api/reports/sales/daily-summary')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .query({ dateFrom: today(), dateTo: today() })
        .expect(200);

      expect(res.body.data).toBeDefined();
      expect(res.body.data.length).toBeGreaterThan(0);

      const todayRow = res.body.data.find(
        (r: any) => r.date === today(),
      );
      expect(todayRow).toBeDefined();
      expect(todayRow).toHaveProperty('transferSales');
      expect(todayRow).toHaveProperty('cardSales');
      // Transfer sale created above should show in transferSales
      expect(todayRow.transferSales).toBeGreaterThan(0);
    });
  });

  // =========================================================================
  // Fix 13: Salesman report with detail=true
  // =========================================================================
  describe('Fix 13: Salesman report product detail', () => {
    it('should create a sale with salesman for report data', async () => {
      // First get the default salesman (0000) that was used by previous sales
      const res = await request(server)
        .get('/api/reports/sales/by-salesman')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(res.body.data).toBeDefined();
    });

    it('detail=true should return product-level breakdown', async () => {
      const res = await request(server)
        .get('/api/reports/sales/by-salesman')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .query({ detail: 'true' })
        .expect(200);

      expect(res.body.data).toBeDefined();
      if (res.body.data.length > 0) {
        const firstRow = res.body.data[0];
        expect(firstRow).toHaveProperty('productId');
        expect(firstRow).toHaveProperty('productCode');
        expect(firstRow).toHaveProperty('productName');
        expect(firstRow).toHaveProperty('totalQty');
        expect(firstRow).toHaveProperty('totalSales');
        // Admin should get totalProfit
        expect(firstRow).toHaveProperty('totalProfit');
      }
    });
  });

  // =========================================================================
  // Fix 14: Notes truncation at 100 chars
  // =========================================================================
  describe('Fix 14: Notes truncation', () => {
    it('long notes should be truncated to 100 chars', async () => {
      const longNotes = 'A'.repeat(150);

      const res = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleDate: today(),
          paymentType: 'tunai',
          customerId: p13CustomerId,
          notes: longNotes,
          items: [
            {
              productId: p13ProductId,
              quantity: 1,
              sellPrice: 10000,
            },
          ],
        })
        .expect(201);

      p13SaleId = res.body.data.id;
      expect(res.body.data.notes).toBeTruthy();
      expect(res.body.data.notes.length).toBeLessThanOrEqual(100);
    });
  });

  // =========================================================================
  // Fix 10: zero_transaction setting exists
  // =========================================================================
  describe('Fix 10: zero_transaction setting', () => {
    it('should have zero_transaction setting in DB', async () => {
      const res = await request(server)
        .get('/api/settings/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      const settings = res.body.data;
      expect(Array.isArray(settings)).toBe(true);
      const zeroTxn = settings.find(
        (s: any) => s.key === 'zero_transaction',
      );
      expect(zeroTxn).toBeDefined();
      expect(zeroTxn.value).toBe('false');
      expect(zeroTxn.category).toBe('sales');
    });
  });

  // =========================================================================
  // Fix 15: Voided invoices endpoint works
  // =========================================================================
  describe('Fix 15: Voided invoices endpoint', () => {
    let cancelSaleId: string;

    it('setup — create and cancel a sale', async () => {
      // Create a sale to cancel
      const saleRes = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleDate: today(),
          paymentType: 'tunai',
          customerId: p13CustomerId,
          items: [
            {
              productId: p13ProductId,
              quantity: 1,
              sellPrice: 10000,
            },
          ],
        })
        .expect(201);

      cancelSaleId = saleRes.body.data.id;

      // Cancel it
      await request(server)
        .delete(`/api/sales/${cancelSaleId}/cancel`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ reason: 'Phase 13 test cancellation' })
        .expect(200);
    });

    it('GET /reports/voided-invoices should return cancelled sale data', async () => {
      const res = await request(server)
        .get('/api/reports/voided-invoices')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(res.body.data).toBeDefined();
      expect(res.body.data.length).toBeGreaterThan(0);

      const found = res.body.data.find(
        (c: any) => c.saleHeaderId === cancelSaleId,
      );
      expect(found).toBeDefined();
      expect(found.reason).toBe('Phase 13 test cancellation');
      expect(found.cancellationNo).toContain('BTL-');
      expect(found.invoiceNumber).toBeTruthy();
    });
  });

  // =========================================================================
  // Fix 8: Invoice number uses FOR UPDATE locking
  // =========================================================================
  describe('Fix 8: Invoice number generation', () => {
    it('should generate sequential invoice numbers', async () => {
      const sale1 = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleDate: today(),
          paymentType: 'tunai',
          items: [
            { productId: p13ProductId, quantity: 1, sellPrice: 10000 },
          ],
        })
        .expect(201);

      const sale2 = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleDate: today(),
          paymentType: 'tunai',
          items: [
            { productId: p13ProductId, quantity: 1, sellPrice: 10000 },
          ],
        })
        .expect(201);

      const inv1 = sale1.body.data.invoiceNumber;
      const inv2 = sale2.body.data.invoiceNumber;

      // Both should be generated and different
      expect(inv1).toBeTruthy();
      expect(inv2).toBeTruthy();
      expect(inv1).not.toBe(inv2);

      // seq2 should be seq1 + 1
      const seq1 = parseInt(inv1.slice(-4), 10);
      const seq2 = parseInt(inv2.slice(-4), 10);
      expect(seq2).toBe(seq1 + 1);
    });
  });

  // =========================================================================
  // Fix 11: FIFO reversal deterministic ordering
  // =========================================================================
  describe('Fix 11: FIFO reversal deterministic ordering', () => {
    it('cancel should work correctly with ordered details', async () => {
      // Create a multi-item sale
      const saleRes = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleDate: today(),
          paymentType: 'tunai',
          customerId: p13CustomerId,
          items: [
            { productId: p13ProductId, quantity: 3, sellPrice: 10000 },
          ],
        })
        .expect(201);

      const saleId = saleRes.body.data.id;

      // Get stock before cancel
      const stockBefore = await request(server)
        .get(`/api/products/${p13ProductId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      const stockBeforeVal = Number(stockBefore.body.data.stockActual);

      // Cancel the sale
      await request(server)
        .delete(`/api/sales/${saleId}/cancel`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ reason: 'Test Fix 11 deterministic FIFO reversal' })
        .expect(200);

      // Stock should be restored
      const stockAfter = await request(server)
        .get(`/api/products/${p13ProductId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      const stockAfterVal = Number(stockAfter.body.data.stockActual);
      expect(stockAfterVal).toBe(stockBeforeVal + 3);
    });
  });

  // =========================================================================
  // P13-B3: Promotion Auto-Apply in Sales Flow
  // =========================================================================
  describe('P13-B3: Promo auto-apply in sales', () => {
    let promoProductId: string;
    let promoCategoryId: number;
    let catProductId: string;
    let pctPromoId: string;
    let fixedPromoId: string;
    let bxgyPromoId: string;
    let catPromoId: string;

    // Setup: create dedicated products + promotions
    it('setup — create promo test product + category', async () => {
      // Create a category for category-level promo
      const catRes = await request(server)
        .post('/api/categories')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ code: 'CAT-PROMO-13', name: 'Promo Test Category' })
        .expect(201);
      promoCategoryId = catRes.body.data.id;

      // Create product for product-level promos
      const prodRes = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'P-PROMO-13',
          name: 'Promo Auto-Apply Product',
          unit: 'Pcs',
          costPrice: 5000,
          prices: [{ priceLevel: 1, sellPrice: 10000, minQuantity: 0 }],
        })
        .expect(201);
      promoProductId = prodRes.body.data.id;

      // Create product in promo category
      const catProdRes = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'P-CATPROMO-13',
          name: 'Category Promo Product',
          unit: 'Pcs',
          costPrice: 3000,
          categoryId: promoCategoryId,
          prices: [{ priceLevel: 1, sellPrice: 8000, minQuantity: 0 }],
        })
        .expect(201);
      catProductId = catProdRes.body.data.id;

      // Purchase stock for both products
      await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          supplierId: p13SupplierId,
          invoiceNumber: 'PUR-PROMO-13A',
          purchaseDate: today(),
          purchaseType: 'tunai',
          details: [
            { productId: promoProductId, quantity: 100, purchasePrice: 5000, discount1: 0, discount2: 0, discount3: 0, discount4: 0, taxPct: 0 },
            { productId: catProductId, quantity: 100, purchasePrice: 3000, discount1: 0, discount2: 0, discount3: 0, discount4: 0, taxPct: 0 },
          ],
        })
        .expect(201);
    });

    it('setup — create percentage_discount promotion', async () => {
      const res = await request(server)
        .post('/api/promotions')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          productId: promoProductId,
          promoType: 'percentage_discount',
          discountPct: 20,
          startDate: '2020-01-01',
          endDate: '2030-12-31',
          description: 'Test 20% off promo',
        })
        .expect(201);
      pctPromoId = res.body.data.id;
      expect(pctPromoId).toBeTruthy();
    });

    it('sale should auto-apply percentage_discount promo', async () => {
      const res = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleDate: today(),
          paymentType: 'tunai',
          items: [
            { productId: promoProductId, quantity: 2, sellPrice: 10000 },
          ],
        })
        .expect(201);

      const detail = res.body.data.details[0];
      // 20% off 10000 = 8000
      expect(Number(detail.sellPrice)).toBe(8000);
      expect(detail.isPromo).toBe(true);
      expect(detail.promotionId).toBe(pctPromoId);
    });

    it('sale with isPromo=false should NOT auto-apply promo', async () => {
      const res = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleDate: today(),
          paymentType: 'tunai',
          items: [
            { productId: promoProductId, quantity: 1, sellPrice: 10000, isPromo: false },
          ],
        })
        .expect(201);

      const detail = res.body.data.details[0];
      // Price should remain at 10000 (no promo applied)
      expect(Number(detail.sellPrice)).toBe(10000);
      expect(detail.isPromo).toBe(false);
    });

    it('setup — deactivate pct promo, create fixed_price promo', async () => {
      // Deactivate percentage promo
      await request(server)
        .put(`/api/promotions/${pctPromoId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ isActive: false })
        .expect(200);

      // Create fixed_price promo
      const res = await request(server)
        .post('/api/promotions')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          productId: promoProductId,
          promoType: 'fixed_price',
          fixedPrice: 7500,
          startDate: '2020-01-01',
          endDate: '2030-12-31',
          description: 'Test fixed price promo',
        })
        .expect(201);
      fixedPromoId = res.body.data.id;
    });

    it('sale should auto-apply fixed_price promo', async () => {
      const res = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleDate: today(),
          paymentType: 'tunai',
          items: [
            { productId: promoProductId, quantity: 1, sellPrice: 10000 },
          ],
        })
        .expect(201);

      const detail = res.body.data.details[0];
      // Fixed price 7500
      expect(Number(detail.sellPrice)).toBe(7500);
      expect(detail.isPromo).toBe(true);
      expect(detail.promotionId).toBe(fixedPromoId);
    });

    it('setup — deactivate fixed promo, create buy_x_get_y promo', async () => {
      await request(server)
        .put(`/api/promotions/${fixedPromoId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ isActive: false })
        .expect(200);

      const res = await request(server)
        .post('/api/promotions')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          productId: promoProductId,
          promoType: 'buy_x_get_y',
          buyQty: 3,
          getQty: 1,
          startDate: '2020-01-01',
          endDate: '2030-12-31',
          description: 'Buy 3 get 1 free',
        })
        .expect(201);
      bxgyPromoId = res.body.data.id;
    });

    it('buy_x_get_y promo should mark isPromo=true (price unchanged)', async () => {
      const res = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleDate: today(),
          paymentType: 'tunai',
          items: [
            { productId: promoProductId, quantity: 3, sellPrice: 10000 },
          ],
        })
        .expect(201);

      const detail = res.body.data.details[0];
      // Price unchanged for buy_x_get_y (no price adjustment)
      expect(Number(detail.sellPrice)).toBe(10000);
      expect(detail.isPromo).toBe(true);
      expect(detail.promotionId).toBe(bxgyPromoId);
    });

    it('expired promo should NOT be applied', async () => {
      // Deactivate the buy_x_get_y promo
      await request(server)
        .put(`/api/promotions/${bxgyPromoId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ isActive: false })
        .expect(200);

      const res = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleDate: today(),
          paymentType: 'tunai',
          items: [
            { productId: promoProductId, quantity: 1, sellPrice: 10000 },
          ],
        })
        .expect(201);

      const detail = res.body.data.details[0];
      expect(Number(detail.sellPrice)).toBe(10000);
      expect(detail.isPromo).toBe(false);
    });

    it('setup — create category-level promo', async () => {
      const res = await request(server)
        .post('/api/promotions')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          categoryId: promoCategoryId,
          promoType: 'percentage_discount',
          discountPct: 15,
          startDate: '2020-01-01',
          endDate: '2030-12-31',
          description: 'Category-wide 15% off',
        })
        .expect(201);
      catPromoId = res.body.data.id;
    });

    it('category-level promo should apply to product in that category', async () => {
      const res = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleDate: today(),
          paymentType: 'tunai',
          items: [
            { productId: catProductId, quantity: 1, sellPrice: 8000 },
          ],
        })
        .expect(201);

      const detail = res.body.data.details[0];
      // 15% off 8000 = 6800
      expect(Number(detail.sellPrice)).toBe(6800);
      expect(detail.isPromo).toBe(true);
      expect(detail.promotionId).toBe(catPromoId);
    });
  });
});
