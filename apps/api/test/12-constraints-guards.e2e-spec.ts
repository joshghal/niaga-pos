import * as request from 'supertest';
import { getServer, closeApp, tokens, ids } from './helpers/test-state';

describe('12-constraints-guards', () => {
  let server: any;

  beforeAll(async () => {
    server = await getServer();
  }, 30000);

  // closeApp moved to last test file (13-deviation-fixes)

  // ===========================================================================
  // Phase 4.9 — Post-Reassessment Deviation Fixes (TDD)
  // ===========================================================================

  // ---------------------------------------------------------------------------
  // Phase 4.9 Batch 1 — CUST-10, SUP-05, PUR-29
  // ---------------------------------------------------------------------------
  describe('Phase 4.9 Batch 1 — Quick Fixes', () => {
    let p49SupplierId: string;
    let p49ProdId: string;
    let p49ChildId: string;
    let p49ParentId: string;

    beforeAll(async () => {
      // Create a supplier for SUP-05 test
      const supRes = await request(server)
        .post('/api/suppliers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ code: 'S-P49-001', name: 'Supplier P49 Test' })
        .expect(201);
      p49SupplierId = supRes.body.data.id;

      // Create a product for SUP-05 purchase
      const prodRes = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'P49-PROD-001',
          name: 'Produk P49 Test',
          unit: 'PCS',
          purchasePrice: 5000,
          prices: [{ priceLevel: 1, sellPrice: 8000 }],
        })
        .expect(201);
      p49ProdId = prodRes.body.data.id;

      // PUR-29: Create parent + child for margin preservation test
      const parentRes = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'P49-PARENT',
          name: 'P49 Parent DUS',
          unit: 'DUS',
          prices: [{ priceLevel: 1, sellPrice: 0 }],
        })
        .expect(201);
      p49ParentId = parentRes.body.data.id;

      const childRes = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'P49-CHILD',
          name: 'P49 Child PCS',
          unit: 'PCS',
          parentProductCode: 'P49-PARENT',
          packQuantity: 10,
          prices: [{ priceLevel: 1, sellPrice: 10000 }],
        })
        .expect(201);
      p49ChildId = childRes.body.data.id;
    });

    it('#P49-B1-01 CUST-10: Cannot delete UMUM customer (code 0000)', async () => {
      // Find UMUM customer by search
      const custRes = await request(server)
        .get('/api/customers?search=0000')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      const umum = custRes.body.data.find((c: any) => c.code === '0000');
      expect(umum).toBeDefined();

      // Try to delete → should be rejected
      await request(server)
        .delete(`/api/customers/${umum.id}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(400);
    });

    it('#P49-B1-02 CUST-10: Cannot rename UMUM customer code', async () => {
      const custRes = await request(server)
        .get('/api/customers?search=0000')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      const umum = custRes.body.data.find((c: any) => c.code === '0000');
      expect(umum).toBeDefined();

      // Try to change code → should be rejected (PUT, not PATCH)
      const res = await request(server)
        .put(`/api/customers/${umum.id}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ code: 'NEW-CODE' })
        .expect(400);
      expect(res.body.message).toContain('UMUM');
    });

    it('#P49-B1-03 SUP-05: Cannot delete supplier with purchase history', async () => {
      // Create a purchase for this supplier
      await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          invoiceNumber: 'PB-P49-SUP05',
          purchaseDate: '2026-02-09',
          supplierId: p49SupplierId,
          purchaseType: 'tunai',
          details: [{ productId: p49ProdId, purchasePrice: 5000, quantity: 5 }],
        })
        .expect(201);

      // Try to delete → should be rejected (has purchase history)
      const res = await request(server)
        .delete(`/api/suppliers/${p49SupplierId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(409);
      expect(res.body.message).toContain('riwayat pembelian');
    });

    it('#P49-B1-04 PUR-29: Packaging cascade preserves existing non-zero margin', async () => {
      // First purchase: child @8000, qty 50 → sets parent margin via cascade
      await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          invoiceNumber: 'PB-P49-CAS1',
          purchaseDate: '2026-02-09',
          supplierId: ids.seededSupplierId,
          purchaseType: 'tunai',
          details: [{ productId: p49ChildId, purchasePrice: 8000, quantity: 50 }],
        })
        .expect(201);

      // Check parent margin was set (should be > 0)
      const parentBefore = await request(server)
        .get(`/api/products/${p49ParentId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      const marginBefore = Number(parentBefore.body.data.margin);
      expect(marginBefore).toBeGreaterThan(0);

      // Second purchase: child @7000 (different price) → parent margin should NOT change
      await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          invoiceNumber: 'PB-P49-CAS2',
          purchaseDate: '2026-02-09',
          supplierId: ids.seededSupplierId,
          purchaseType: 'tunai',
          details: [{ productId: p49ChildId, purchasePrice: 7000, quantity: 50 }],
        })
        .expect(201);

      // Parent margin should remain unchanged (preserved)
      const parentAfter = await request(server)
        .get(`/api/products/${p49ParentId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(Number(parentAfter.body.data.margin)).toBe(marginBefore);
    });
  });

  // ---------------------------------------------------------------------------
  // Phase 4.9 Batch 2 — PAY-03: AR/AP Outstanding Includes DP
  // ---------------------------------------------------------------------------
  describe('Phase 4.9 Batch 2 — AR/AP Outstanding Fix', () => {
    let p49ArCustomerId: string;
    let p49ArProdId: string;
    let p49ApSupplierId: string;
    let p49ApProdId: string;

    beforeAll(async () => {
      // Customer for AR tests
      const custRes = await request(server)
        .post('/api/customers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ code: 'C-P49-AR', name: 'Customer P49 AR', priceType: 1, creditLimit: 1000000 })
        .expect(201);
      p49ArCustomerId = custRes.body.data.id;

      // Product for AR tests (needs stock)
      const prodRes = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'P49-AR-PROD',
          name: 'P49 AR Product',
          unit: 'PCS',
          purchasePrice: 5000,
          prices: [{ priceLevel: 1, sellPrice: 10000 }],
        })
        .expect(201);
      p49ArProdId = prodRes.body.data.id;

      // Stock it via purchase
      await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          invoiceNumber: 'PB-P49-AR-STOCK',
          purchaseDate: '2026-02-09',
          supplierId: ids.seededSupplierId,
          purchaseType: 'tunai',
          details: [{ productId: p49ArProdId, purchasePrice: 5000, quantity: 100 }],
        })
        .expect(201);

      // Supplier for AP tests
      const supRes = await request(server)
        .post('/api/suppliers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ code: 'S-P49-AP', name: 'Supplier P49 AP' })
        .expect(201);
      p49ApSupplierId = supRes.body.data.id;

      // Product for AP tests
      const apProdRes = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'P49-AP-PROD',
          name: 'P49 AP Product',
          unit: 'PCS',
          purchasePrice: 5000,
          prices: [{ priceLevel: 1, sellPrice: 8000 }],
        })
        .expect(201);
      p49ApProdId = apProdRes.body.data.id;
    });

    it('#P49-B2-01 PAY-03: AR payment on kredit sale with DP — outstanding excludes DP', async () => {
      // Kredit sale: total=100000, DP=40000 → outstanding should be 60000
      const saleRes = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleDate: '2026-02-09',
          paymentType: 'kredit',
          customerId: p49ArCustomerId,
          salesmanId: ids.seededSalesmanId,
          downPayment: 40000,
          dueDate: '2026-03-09',
          items: [{ productId: p49ArProdId, quantity: 10, sellPrice: 10000 }],
        })
        .expect(201);
      const saleId = saleRes.body.data.id;

      // Pay exactly 60000 (the remaining after DP) → should succeed and flip to lunas
      const payRes = await request(server)
        .post('/api/payments/receivables')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleHeaderId: saleId,
          paymentDate: '2026-02-09',
          amount: 60000,
        })
        .expect(201);
      expect(payRes.body.data.isFullyPaid).toBe(true);
    });

    it('#P49-B2-02 PAY-03: AR payment on kredit sale with DP — over-payment rejected', async () => {
      // Another kredit sale: total=100000, DP=40000
      const saleRes = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleDate: '2026-02-09',
          paymentType: 'kredit',
          customerId: p49ArCustomerId,
          salesmanId: ids.seededSalesmanId,
          downPayment: 40000,
          dueDate: '2026-03-09',
          items: [{ productId: p49ArProdId, quantity: 10, sellPrice: 10000 }],
        })
        .expect(201);
      const saleId = saleRes.body.data.id;

      // Try to pay 70000 → should be rejected (outstanding is only 60000)
      const res = await request(server)
        .post('/api/payments/receivables')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleHeaderId: saleId,
          paymentDate: '2026-02-09',
          amount: 70000,
        })
        .expect(400);
      expect(res.body.message).toContain('melebihi');
    });

    it('#P49-B2-03 PAY-03: AP payment on kredit purchase with DP — outstanding excludes DP', async () => {
      // Kredit purchase: total=50000, DP=20000 → outstanding should be 30000
      const purchRes = await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          invoiceNumber: 'PB-P49-AP-DP',
          purchaseDate: '2026-02-09',
          supplierId: p49ApSupplierId,
          purchaseType: 'kredit',
          downPayment: 20000,
          dueDate: '2026-03-09',
          details: [{ productId: p49ApProdId, purchasePrice: 5000, quantity: 10 }],
        })
        .expect(201);
      const purchaseId = purchRes.body.data.id;

      // Pay exactly 30000 → should succeed and flip to lunas
      const payRes = await request(server)
        .post('/api/payments/payables')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          purchaseHeaderId: purchaseId,
          paymentDate: '2026-02-09',
          amount: 30000,
        })
        .expect(201);
      expect(payRes.body.data.isFullyPaid).toBe(true);
    });

    it('#P49-B2-04 PAY-03: AP payment on kredit purchase with DP — over-payment rejected', async () => {
      // Another kredit purchase: total=50000, DP=20000
      const purchRes = await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          invoiceNumber: 'PB-P49-AP-DP2',
          purchaseDate: '2026-02-09',
          supplierId: p49ApSupplierId,
          purchaseType: 'kredit',
          downPayment: 20000,
          dueDate: '2026-03-09',
          details: [{ productId: p49ApProdId, purchasePrice: 5000, quantity: 10 }],
        })
        .expect(201);
      const purchaseId = purchRes.body.data.id;

      // Try to pay 40000 → should be rejected (outstanding is only 30000)
      const res = await request(server)
        .post('/api/payments/payables')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          purchaseHeaderId: purchaseId,
          paymentDate: '2026-02-09',
          amount: 40000,
        })
        .expect(400);
      expect(res.body.message).toContain('melebihi');
    });
  });

  // ---------------------------------------------------------------------------
  // Phase 4.9 Batch 3 — Returns + Koreksi Fixes
  // ---------------------------------------------------------------------------
  describe('Phase 4.9 Batch 3 — Returns & Koreksi', () => {
    let p49RetProdId: string;
    let p49RetSaleId: string;
    let p49RetPurchaseId: string;
    let p49RetCustomerId: string;
    let p49RetSupplierId: string;

    beforeAll(async () => {
      // Customer for return tests
      const custRes = await request(server)
        .post('/api/customers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ code: 'C-P49-RET', name: 'Customer P49 Return', priceType: 1, creditLimit: 500000 })
        .expect(201);
      p49RetCustomerId = custRes.body.data.id;

      // Supplier for return tests
      const supRes = await request(server)
        .post('/api/suppliers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ code: 'S-P49-RET', name: 'Supplier P49 Return' })
        .expect(201);
      p49RetSupplierId = supRes.body.data.id;

      // Product for return tests
      const prodRes = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'P49-RET-PROD',
          name: 'Produk P49 Return',
          unit: 'PCS',
          purchasePrice: 5000,
          prices: [{ priceLevel: 1, sellPrice: 10000 }],
        })
        .expect(201);
      p49RetProdId = prodRes.body.data.id;

      // Stock via purchase (do NOT validate — FIFO only consumes isValidated=false batches)
      await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          invoiceNumber: 'PB-P49-RET-STK',
          purchaseDate: '2026-02-08',
          supplierId: p49RetSupplierId,
          purchaseType: 'tunai',
          details: [{ productId: p49RetProdId, purchasePrice: 5000, quantity: 100 }],
        })
        .expect(201);

      // Tunai sale for sale return tests
      const saleRes = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleDate: '2026-02-09',
          paymentType: 'tunai',
          customerId: p49RetCustomerId,
          salesmanId: ids.seededSalesmanId,
          items: [{ productId: p49RetProdId, quantity: 10, sellPrice: 10000 }],
        })
        .expect(201);
      p49RetSaleId = saleRes.body.data.id;
    });

    it('#P49-B3-01 RET-03: Sale return with future date rejected', async () => {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      const tomorrowStr = tomorrow.toISOString().slice(0, 10);

      const res = await request(server)
        .post('/api/returns/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleHeaderId: p49RetSaleId,
          returnDate: tomorrowStr,
          productId: p49RetProdId,
          quantity: 1,
        })
        .expect(400);
      expect(res.body.message).toContain('lebih dari hari ini');
    });

    it('#P49-B3-02 RET-03: Sale return before sale date rejected', async () => {
      const res = await request(server)
        .post('/api/returns/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleHeaderId: p49RetSaleId,
          returnDate: '2026-02-08', // sale was on 2026-02-09
          productId: p49RetProdId,
          quantity: 1,
        })
        .expect(400);
      expect(res.body.message).toContain('lebih kecil dari tanggal faktur');
    });

    it('#P49-B3-03 RET-04: Purchase return with future date rejected', async () => {
      // Create a validated purchase for this test
      const purchRes = await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          invoiceNumber: 'PB-P49-RET04',
          purchaseDate: '2026-02-09',
          supplierId: p49RetSupplierId,
          purchaseType: 'tunai',
          details: [{ productId: p49RetProdId, purchasePrice: 5000, quantity: 20 }],
        })
        .expect(201);
      const detail = purchRes.body.data.details[0];
      await request(server)
        .patch(`/api/purchases/${purchRes.body.data.id}/details/${detail.id}/validate`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      p49RetPurchaseId = purchRes.body.data.id;

      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      const tomorrowStr = tomorrow.toISOString().slice(0, 10);

      const res = await request(server)
        .post('/api/returns/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          purchaseHeaderId: p49RetPurchaseId,
          returnDate: tomorrowStr,
          productId: p49RetProdId,
          quantity: 1,
        })
        .expect(400);
      expect(res.body.message).toContain('lebih dari hari ini');
    });

    // RET-09 skipped: isValidated field is dual-purpose (FIFO availability vs supervisor approval)
    // Deferred to Phase 5 when field separation is implemented

    it('#P49-B3-04 PUR-21: Purchase koreksi deletes old kas entries', async () => {
      // Create a tunai purchase WITH createKasEntry=true
      const purchRes = await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          invoiceNumber: 'PB-P49-KOR',
          purchaseDate: '2026-02-09',
          supplierId: p49RetSupplierId,
          purchaseType: 'tunai',
          createKasEntry: true,
          details: [{ productId: p49RetProdId, purchasePrice: 5000, quantity: 10 }],
        })
        .expect(201);
      const purchaseId = purchRes.body.data.id;

      // Verify kas entry exists
      const kasBefore = await request(server)
        .get('/api/finance/cash')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      const hasKasForPurchase = kasBefore.body.data.some(
        (k: any) => k.referenceId === purchaseId && k.referenceType === 'purchase',
      );
      expect(hasKasForPurchase).toBe(true);

      // Koreksi (update) the purchase → old kas entry should be deleted
      await request(server)
        .put(`/api/purchases/${purchaseId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          invoiceNumber: 'PB-P49-KOR',
          purchaseDate: '2026-02-09',
          supplierId: p49RetSupplierId,
          purchaseType: 'tunai',
          details: [{ productId: p49RetProdId, purchasePrice: 6000, quantity: 8 }],
        })
        .expect(200);

      // Verify old kas entry is gone
      const kasAfter = await request(server)
        .get('/api/finance/cash')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      const hasOldKas = kasAfter.body.data.some(
        (k: any) => k.referenceId === purchaseId && k.referenceType === 'purchase',
      );
      expect(hasOldKas).toBe(false);
    });
  });

  // ====================================================================
  // Phase 4.10 — Post-MDB-Scan Deviation Fixes (5 fixes, 7 tests)
  // CUST-07: Discount > 100% validation
  // SALES-01: Commission > 100% validation
  // SALES-03: Salesman delete check vs sale history
  // DEV-PUR-18: Validation purchases skip stock update
  // DEV-PUR-15: "NV-" prefix reserved for validation purchases
  // ====================================================================

  describe('Phase 4.10 — Post-MDB-Scan Fixes', () => {
    it('#P410-01 CUST-07: Customer discount > 100% rejected', async () => {
      const res = await request(server)
        .post('/api/customers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ code: 'C-P410-DISC', name: 'Over Discount Customer', defaultDiscount: 150 })
        .expect(400);
      expect(res.body.message).toBeDefined();
    });

    it('#P410-02 CUST-07: Customer discount exactly 100% accepted', async () => {
      const res = await request(server)
        .post('/api/customers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ code: 'C-P410-100', name: 'Full Discount Customer', defaultDiscount: 100 })
        .expect(201);
      expect(res.body.data.id).toBeDefined();
    });

    it('#P410-03 SALES-01: Salesman commission > 100% rejected', async () => {
      const res = await request(server)
        .post('/api/salesman')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ code: 'S-P410-COMM', name: 'Over Commission Salesman', commissionRate: 101 })
        .expect(400);
      expect(res.body.message).toBeDefined();
    });

    it('#P410-04 SALES-03: Cannot delete salesman with sale history', async () => {
      // seededSalesmanId already has sales from earlier tests
      await request(server)
        .delete(`/api/salesman/${ids.seededSalesmanId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(409);
    });

    it('#P410-05 SALES-03: Can delete salesman without sale history', async () => {
      // Create a fresh salesman with no sales
      const smRes = await request(server)
        .post('/api/salesman')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ code: 'S-P410-DEL', name: 'Deletable Salesman' })
        .expect(201);
      const freshId = smRes.body.data.id;

      await request(server)
        .delete(`/api/salesman/${freshId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
    });

    it('#P410-06 DEV-PUR-15: "NV-" prefix rejected for non-validation purchase', async () => {
      await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          invoiceNumber: 'NV-260209-TEST',
          purchaseDate: '2026-02-09',
          supplierId: ids.seededSupplierId,
          purchaseType: 'tunai',
          details: [{ productId: ids.seededProductId, purchasePrice: 1000, quantity: 1 }],
        })
        .expect(400);
    });

    it('#P410-07 DEV-PUR-18: Validation purchase does not increase stock', async () => {
      // Create a dedicated product for this test
      const prodRes = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'P410-VAL-PROD',
          name: 'Validation Test Product',
          unit: 'PCS',
          purchasePrice: 5000,
          prices: [{ priceLevel: 1, sellPrice: 10000 }],
        })
        .expect(201);
      const valProdId = prodRes.body.data.id;

      // Stock a normal purchase first (stock should increase)
      await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          invoiceNumber: 'PB-P410-NORM',
          purchaseDate: '2026-02-09',
          supplierId: ids.seededSupplierId,
          purchaseType: 'tunai',
          details: [{ productId: valProdId, purchasePrice: 5000, quantity: 10 }],
        })
        .expect(201);

      // Check stock after normal purchase
      const stockBefore = await request(server)
        .get(`/api/products/${valProdId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(Number(stockBefore.body.data.stockActual)).toBe(10);

      // Now create a validation purchase (stock should NOT increase)
      await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          invoiceNumber: 'NV-260209-P410',
          purchaseDate: '2026-02-09',
          supplierId: ids.seededSupplierId,
          purchaseType: 'tunai',
          isValidation: true,
          details: [{ productId: valProdId, purchasePrice: 5000, quantity: 20 }],
        })
        .expect(201);

      // Stock should still be 10 (validation purchase doesn't count)
      const stockAfter = await request(server)
        .get(`/api/products/${valProdId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(Number(stockAfter.body.data.stockActual)).toBe(10);
    });
  });
});
