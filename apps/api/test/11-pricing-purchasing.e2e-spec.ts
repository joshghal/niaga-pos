import * as request from 'supertest';
import { getServer, tokens, ids } from './helpers/test-state';

describe('11-pricing-purchasing', () => {
  let server: any;

  beforeAll(async () => {
    server = await getServer();
  }, 30000);

  // ====================================================================
  // PHASE 4.7 Batch 5 — Pricing Engine (B1 + B2 + B3)
  // ====================================================================
  describe('Phase 4.7 Batch 5 — Pricing Engine', () => {
    let b5PriceProdId: string;
    let b5PriceCustL2Id: string;

    it('#B5P-setup create product with multiple price levels + customer', async () => {
      // Create product with 3 price levels + breakpoints
      const prodRes = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'B5P-PROD-001',
          name: 'Price Test Product',
          unit: 'PCS',
          prices: [
            { priceLevel: 1, sellPrice: 10000, minQuantity: 0 },
            { priceLevel: 2, sellPrice: 9000, minQuantity: 0 },
            { priceLevel: 3, sellPrice: 8000, minQuantity: 50 },
          ],
        })
        .expect(201);
      b5PriceProdId = prodRes.body.data.id;

      // Stock the product
      await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          invoiceNumber: 'PB-B5P-001',
          purchaseDate: '2026-02-09',
          supplierId: ids.seededSupplierId,
          purchaseType: 'tunai',
          details: [{ productId: b5PriceProdId, purchasePrice: 5000, quantity: 200 }],
        })
        .expect(201);

      // Create customer with priceType=2
      const custRes = await request(server)
        .post('/api/customers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ code: 'C-B5P-L2', name: 'Level 2 Customer', priceType: 2, creditLimit: 500000 })
        .expect(201);
      b5PriceCustL2Id = custRes.body.data.id;
    });

    it('#B5P-01 sale without sellPrice uses customer price level', async () => {
      // Customer priceType=2 → should get priceLevel 2 = 9000
      const res = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleDate: '2026-02-09',
          paymentType: 'tunai',
          customerId: b5PriceCustL2Id,
          items: [{ productId: b5PriceProdId, quantity: 5 }],
        })
        .expect(201);

      // total = 9000 × 5 = 45000
      expect(Number(res.body.data.total)).toBe(45000);
    });

    it('#B5P-02 explicit sellPrice overrides price level resolution', async () => {
      // Even though customer is priceType=2 (9000), explicit 7500 should be used
      const res = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleDate: '2026-02-09',
          paymentType: 'tunai',
          customerId: b5PriceCustL2Id,
          items: [{ productId: b5PriceProdId, sellPrice: 7500, quantity: 4 }],
        })
        .expect(201);

      // total = 7500 × 4 = 30000
      expect(Number(res.body.data.total)).toBe(30000);
    });

    it('#B5P-03 quantity breakpoint overrides customer level', async () => {
      // priceLevel 3 has minQuantity=50, sellPrice=8000
      // Customer priceType=2 → base=9000, but qty=60 triggers breakpoint → 8000
      const res = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleDate: '2026-02-09',
          paymentType: 'tunai',
          customerId: b5PriceCustL2Id,
          items: [{ productId: b5PriceProdId, quantity: 60 }],
        })
        .expect(201);

      // total = 8000 × 60 = 480000
      expect(Number(res.body.data.total)).toBe(480000);
    });

    it('#B5P-04 priceLevel 1 used when customer level not found', async () => {
      // Create customer with priceType=5 (no priceLevel 5 exists)
      const custRes = await request(server)
        .post('/api/customers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ code: 'C-B5P-L5', name: 'Level 5 Customer', priceType: 5, creditLimit: 500000 })
        .expect(201);

      const res = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleDate: '2026-02-09',
          paymentType: 'tunai',
          customerId: custRes.body.data.id,
          items: [{ productId: b5PriceProdId, quantity: 3 }],
        })
        .expect(201);

      // Falls back to priceLevel 1 = 10000, total = 10000 × 3 = 30000
      expect(Number(res.body.data.total)).toBe(30000);
    });
  });

  // ===========================================================================
  // Phase 4.7 Batch 6 — Extended Barcode Lookup (B4)
  // ===========================================================================
  describe('Phase 4.7 Batch 6 — Extended Barcode Lookup', () => {
    let b6ProductId: string;

    it('#B6-setup create product with barcode for lookup tests', async () => {
      const res = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'B6XYZQ-001',
          name: 'Barcode Test Product',
          barcode: '5577009944XQ',
          unit: 'PCS',
          prices: [{ priceLevel: 1, sellPrice: 5000 }],
        })
        .expect(201);
      b6ProductId = res.body.data.id;
      expect(b6ProductId).toBeDefined();
    });

    it('#B6-01 lookup by exact barcode', async () => {
      const res = await request(server)
        .get('/api/products/lookup?barcode=5577009944XQ')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(res.body.data.id).toBe(b6ProductId);
    });

    it('#B6-02 lookup by product code', async () => {
      const res = await request(server)
        .get('/api/products/lookup?barcode=B6XYZQ-001')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(res.body.data.id).toBe(b6ProductId);
    });

    it('#B6-03 lookup by last 4 digits of barcode', async () => {
      const res = await request(server)
        .get('/api/products/lookup?barcode=44XQ')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(res.body.data.id).toBe(b6ProductId);
    });

    it('#B6-04 lookup by EAN13 trims check digit', async () => {
      // Create product with 12-char barcode
      const res12 = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'B6-PROD-EAN',
          name: 'EAN13 Test Product',
          barcode: '772288334455',
          unit: 'PCS',
          prices: [{ priceLevel: 1, sellPrice: 6000 }],
        })
        .expect(201);

      // Lookup with 13-char EAN13 (appended check digit '9') → trims to 12 chars
      const res = await request(server)
        .get('/api/products/lookup?barcode=7722883344559')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(res.body.data.id).toBe(res12.body.data.id);
    });

    it('#B6-05 lookup returns 404 when nothing found', async () => {
      await request(server)
        .get('/api/products/lookup?barcode=NONEXISTENT999')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(404);
    });
  });

  // ===========================================================================
  // Phase 4.7 Batch 7 — Packaging Margin Cascade (B6)
  // ===========================================================================
  describe('Phase 4.7 Batch 7 — Packaging Margin Cascade', () => {
    let b7ChildId: string;
    let b7ParentId: string;

    it('#B7C-setup create parent + child product for cascade tests', async () => {
      // Create parent product (unit: DUS) with sellPrice=0 (will be set by cascade)
      const parentRes = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'B7-PARENT-DUS',
          name: 'Parent DUS Product',
          unit: 'DUS',
          prices: [{ priceLevel: 1, sellPrice: 0 }],
        })
        .expect(201);
      b7ParentId = parentRes.body.data.id;

      // Create child product (unit: PCS, packQty=12, parentProductCode=B7-PARENT-DUS)
      const childRes = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'B7-CHILD-PCS',
          name: 'Child PCS Product',
          unit: 'PCS',
          parentProductCode: 'B7-PARENT-DUS',
          packQuantity: 12,
          prices: [{ priceLevel: 1, sellPrice: 15000 }],
        })
        .expect(201);
      b7ChildId = childRes.body.data.id;
    });

    it('#B7C-01 purchase child updates parent costPrice = child / packQuantity', async () => {
      // Purchase child @12000 → costPrice=12000, margin from priceLevel1=15000
      await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          invoiceNumber: 'PB-B7C-001',
          purchaseDate: '2026-02-09',
          supplierId: ids.seededSupplierId,
          purchaseType: 'tunai',
          details: [{ productId: b7ChildId, purchasePrice: 12000, quantity: 100 }],
        })
        .expect(201);

      // Verify child costPrice & margin
      const childRes = await request(server)
        .get(`/api/products/${b7ChildId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(Number(childRes.body.data.costPrice)).toBe(12000);
      // Child margin = (15000/12000 - 1) × 100 = 25%
      expect(Number(childRes.body.data.margin)).toBeCloseTo(25, 0);

      // Verify parent costPrice = 12000 / 12 = 1000
      const parentRes = await request(server)
        .get(`/api/products/${b7ParentId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(Number(parentRes.body.data.costPrice)).toBe(1000);
    });

    it('#B7C-02 parent margin = child margin × 1.5', async () => {
      // Child margin ≈ 25%, parent margin = 25 × 1.5 = 37.5%
      const parentRes = await request(server)
        .get(`/api/products/${b7ParentId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(Number(parentRes.body.data.margin)).toBeCloseTo(37.5, 0);
    });

    it('#B7C-03 parent sellPrice updated when currently 0', async () => {
      // Parent had sellPrice=0, cascade should set it = costPrice × (1 + margin/100)
      // = 1000 × 1.375 = 1375 (rounded to 0 decimals)
      const parentRes = await request(server)
        .get(`/api/products/${b7ParentId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      const parentPriceLevel1 = parentRes.body.data.prices.find((p: any) => p.priceLevel === 1);
      expect(Number(parentPriceLevel1.sellPrice)).toBe(1375);
    });

    it('#B7C-04 parent sellPrice unchanged when already set', async () => {
      // Parent now has sellPrice=1375. Purchase child again → parent sellPrice should NOT change
      await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          invoiceNumber: 'PB-B7C-002',
          purchaseDate: '2026-02-09',
          supplierId: ids.seededSupplierId,
          purchaseType: 'tunai',
          details: [{ productId: b7ChildId, purchasePrice: 11000, quantity: 50 }],
        })
        .expect(201);

      const parentRes = await request(server)
        .get(`/api/products/${b7ParentId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      const parentPriceLevel1 = parentRes.body.data.prices.find((p: any) => p.priceLevel === 1);
      // sellPrice should remain 1375 (not recalculated since it's > 0)
      expect(Number(parentPriceLevel1.sellPrice)).toBe(1375);
    });

    it('#B7C-05 no crash when product has no parent', async () => {
      // Purchase a product with no parentProductCode → should succeed without cascade errors
      const res = await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          invoiceNumber: 'PB-B7C-003',
          purchaseDate: '2026-02-09',
          supplierId: ids.seededSupplierId,
          purchaseType: 'tunai',
          details: [{ productId: b7ParentId, purchasePrice: 900, quantity: 10 }],
        })
        .expect(201);
      expect(res.body.message).toBeDefined();
    });
  });

  // ===========================================================================
  // Phase 4.7 Batch 8 — Integration Tests & Final Validation
  // ===========================================================================
  describe('Phase 4.7 Batch 8 — Integration Tests', () => {
    let int1ProdId: string;
    let int1CustId: string;

    it('#INT-setup create product + customer for integration tests', async () => {
      const prodRes = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'INT-PROD-001',
          name: 'Integration Test Product',
          unit: 'PCS',
          prices: [
            { priceLevel: 1, sellPrice: 10000 },
            { priceLevel: 2, sellPrice: 9000 },
          ],
        })
        .expect(201);
      int1ProdId = prodRes.body.data.id;

      // Stock it
      await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          invoiceNumber: 'PB-INT-001',
          purchaseDate: '2026-02-09',
          supplierId: ids.seededSupplierId,
          purchaseType: 'tunai',
          details: [{ productId: int1ProdId, purchasePrice: 5000, quantity: 500 }],
        })
        .expect(201);

      const custRes = await request(server)
        .post('/api/customers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ code: 'C-INT-001', name: 'Integration Customer', priceType: 2, creditLimit: 1000000 })
        .expect(201);
      int1CustId = custRes.body.data.id;
    });

    it('#INT-01 full AR lifecycle with SUM-based recalculation', async () => {
      // Create kredit sale → total = 9000 × 10 = 90000
      const saleRes = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleDate: '2026-02-09',
          paymentType: 'kredit',
          customerId: int1CustId,
          downPayment: 10000,
          items: [{ productId: int1ProdId, sellPrice: 9000, quantity: 10 }],
        })
        .expect(201);
      const saleId = saleRes.body.data.id;
      expect(Number(saleRes.body.data.total)).toBe(90000);

      // AR should be 90000 - 10000 = 80000 (total - totalPaid, where totalPaid=DP for kredit)
      const cust1 = await request(server)
        .get(`/api/customers/${int1CustId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(Number(cust1.body.outstandingAr)).toBe(80000);

      // Partial payment 30000
      await request(server)
        .post('/api/payments/receivables')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ saleHeaderId: saleId, amount: 30000, paymentDate: '2026-02-09' })
        .expect(201);

      // AR should now be 90000 - 40000 = 50000 (SUM-based)
      const cust2 = await request(server)
        .get(`/api/customers/${int1CustId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(Number(cust2.body.outstandingAr)).toBe(50000);

      // Full remaining payment 50000
      await request(server)
        .post('/api/payments/receivables')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ saleHeaderId: saleId, amount: 50000, paymentDate: '2026-02-09' })
        .expect(201);

      // AR should be 0 and settlement = lunas
      const cust3 = await request(server)
        .get(`/api/customers/${int1CustId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(Number(cust3.body.outstandingAr)).toBe(0);
    });

    it('#INT-02 batch settlement creates payment records (DEV-PAY-22)', async () => {
      // Create 2 kredit sales with PAST MONTH date (batch settle only targets old invoices)
      const sale1 = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleDate: '2026-01-10',
          paymentType: 'kredit',
          customerId: int1CustId,
          downPayment: 0,
          items: [{ productId: int1ProdId, sellPrice: 9000, quantity: 5 }],
        })
        .expect(201);

      const sale2 = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleDate: '2026-01-15',
          paymentType: 'kredit',
          customerId: int1CustId,
          downPayment: 0,
          items: [{ productId: int1ProdId, sellPrice: 9000, quantity: 3 }],
        })
        .expect(201);

      // AR should be (45000 + 27000) = 72000
      const custBefore = await request(server)
        .get(`/api/customers/${int1CustId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(Number(custBefore.body.outstandingAr)).toBe(72000);

      // Batch settle all
      const settleRes = await request(server)
        .post('/api/payments/receivables/batch')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ customerId: int1CustId, paymentDate: '2026-02-09' })
        .expect(201);
      expect(settleRes.body.data.settledInvoices.length).toBe(2);

      // DEV-PAY-22: Each settled invoice should have a receipt number
      for (const inv of settleRes.body.data.settledInvoices) {
        expect(inv).toHaveProperty('receiptNumber');
        expect(inv.receiptNumber).toMatch(/^KP-/);
      }

      // AR = 0
      const custAfter = await request(server)
        .get(`/api/customers/${int1CustId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(Number(custAfter.body.outstandingAr)).toBe(0);
    });

    it('#INT-03 optional gates default to no side effects', async () => {
      // Purchase tunai WITHOUT createKasEntry → no kas
      const purchRes = await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          invoiceNumber: 'PB-INT-GATE',
          purchaseDate: '2026-02-09',
          supplierId: ids.seededSupplierId,
          purchaseType: 'tunai',
          details: [{ productId: int1ProdId, purchasePrice: 5000, quantity: 10 }],
        })
        .expect(201);
      expect(purchRes.body.data.hasKasEntry).toBeFalsy();
    });

    it('#INT-04 sale with price level resolution end-to-end', async () => {
      // int1CustId has priceType=2 → should resolve priceLevel2=9000
      const res = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleDate: '2026-02-09',
          paymentType: 'tunai',
          customerId: int1CustId,
          items: [{ productId: int1ProdId, quantity: 7 }],
        })
        .expect(201);
      // 9000 × 7 = 63000
      expect(Number(res.body.data.total)).toBe(63000);
    });

    it('#INT-05 transfer to non-branch customer rejected (DEV-P1-05)', async () => {
      // int1CustId is a regular customer (not branch) → transfer should be rejected
      const res = await request(server)
        .post('/api/inventory/transfers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          transferDate: '2026-02-09',
          destinationCustomerId: int1CustId,
          items: [{ productId: int1ProdId, quantity: 2 }],
        })
        .expect(400);
      expect(res.body.message).toContain('bukan cabang');
    });
  });

  // ===========================================================================
  // Phase 4.8 Batch 1 — Purchase Fixes (DEV-PUR-10, DEV-PUR-11, DEV-PUR-12)
  // ===========================================================================
  describe('Phase 4.8 Batch 1 — Purchase Fixes', () => {
    let p48ProductId: string;

    it('#P48-setup create product for purchase tests', async () => {
      const res = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'P48-PROD-001',
          name: 'Phase 4.8 Test Product',
          unit: 'PCS',
          prices: [
            { priceLevel: 1, sellPrice: 10000 },
          ],
        })
        .expect(201);
      p48ProductId = res.body.data.id;
    });

    it('#P48-B1-01 DEV-PUR-10: Auto-generate purchase invoice when not provided', async () => {
      const res = await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          purchaseDate: '2026-02-09',
          supplierId: ids.seededSupplierId,
          purchaseType: 'tunai',
          details: [{ productId: p48ProductId, purchasePrice: 5000, quantity: 10 }],
        })
        .expect(201);

      // Invoice should be auto-generated with PB- prefix (from seed setting)
      expect(res.body.data.invoiceNumber).toMatch(/^PB-\d{6}\d{4}$/);
    });

    it('#P48-B1-02 DEV-PUR-10: Manual invoice still works', async () => {
      const res = await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          invoiceNumber: 'MANUAL-P48-001',
          purchaseDate: '2026-02-09',
          supplierId: ids.seededSupplierId,
          purchaseType: 'tunai',
          details: [{ productId: p48ProductId, purchasePrice: 5000, quantity: 5 }],
        })
        .expect(201);

      expect(res.body.data.invoiceNumber).toBe('MANUAL-P48-001');
    });

    it('#P48-B1-03 DEV-PUR-10: Duplicate manual invoice still rejected', async () => {
      await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          invoiceNumber: 'MANUAL-P48-001',
          purchaseDate: '2026-02-09',
          supplierId: ids.seededSupplierId,
          purchaseType: 'tunai',
          details: [{ productId: p48ProductId, purchasePrice: 5000, quantity: 5 }],
        })
        .expect(409);
    });

    it('#P48-B1-04 DEV-PUR-11: Purchase updates all price levels when sellPrices provided', async () => {
      // Create a fresh product for isolated pricing test
      const prodRes = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'P48-PRICE-001',
          name: 'Multi-Price Product',
          unit: 'PCS',
          prices: [
            { priceLevel: 1, sellPrice: 10000 },
          ],
        })
        .expect(201);
      const priceProdId = prodRes.body.data.id;

      // Purchase with sellPrices for levels 1-3
      await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          invoiceNumber: 'PB-P48-PRICE-001',
          purchaseDate: '2026-02-09',
          supplierId: ids.seededSupplierId,
          purchaseType: 'tunai',
          details: [{
            productId: priceProdId,
            purchasePrice: 5000,
            quantity: 20,
            sellPrices: [
              { priceLevel: 1, sellPrice: 12000 },
              { priceLevel: 2, sellPrice: 11000 },
              { priceLevel: 3, sellPrice: 10500 },
            ],
          }],
        })
        .expect(201);

      // Verify all price levels
      const prod = await request(server)
        .get(`/api/products/${priceProdId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      const prices = prod.body.data.prices;
      const priceMap = new Map(prices.map((p: any) => [p.priceLevel, Number(p.sellPrice)]));
      expect(priceMap.get(1)).toBe(12000);
      expect(priceMap.get(2)).toBe(11000);
      expect(priceMap.get(3)).toBe(10500);
    });

    it('#P48-B1-05 DEV-PUR-11: Backward compat — sellPrice still updates level 1 only', async () => {
      // Create fresh product
      const prodRes = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'P48-COMPAT-001',
          name: 'Compat Product',
          unit: 'PCS',
          prices: [
            { priceLevel: 1, sellPrice: 8000 },
            { priceLevel: 2, sellPrice: 7500 },
          ],
        })
        .expect(201);
      const compatProdId = prodRes.body.data.id;

      // Purchase with only sellPrice (no sellPrices array)
      await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          invoiceNumber: 'PB-P48-COMPAT-001',
          purchaseDate: '2026-02-09',
          supplierId: ids.seededSupplierId,
          purchaseType: 'tunai',
          details: [{
            productId: compatProdId,
            purchasePrice: 4000,
            quantity: 10,
            sellPrice: 9000,
          }],
        })
        .expect(201);

      // Verify level 1 updated, level 2 unchanged
      const prod = await request(server)
        .get(`/api/products/${compatProdId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      const prices = prod.body.data.prices;
      const priceMap = new Map(prices.map((p: any) => [p.priceLevel, Number(p.sellPrice)]));
      expect(priceMap.get(1)).toBe(9000);
      expect(priceMap.get(2)).toBe(7500); // unchanged
    });

    it('#P48-B1-06 DEV-PUR-12: Kredit purchase with DP creates kas keluar when createKasEntry=true', async () => {
      // Get current kas entries count
      const kasBefore = await request(server)
        .get('/api/finance/cash')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      const kasCountBefore = kasBefore.body.meta.total;

      // Kredit purchase with DP and createKasEntry=true
      await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          invoiceNumber: 'PB-P48-KREDIT-DP-001',
          purchaseDate: '2026-02-09',
          supplierId: ids.seededSupplierId,
          purchaseType: 'kredit',
          downPayment: 50000,
          dueDate: '2026-03-09',
          createKasEntry: true,
          details: [{ productId: p48ProductId, purchasePrice: 5000, quantity: 50 }],
        })
        .expect(201);

      // Verify kas keluar was created for DP amount
      const kasAfter = await request(server)
        .get('/api/finance/cash')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(kasAfter.body.meta.total).toBe(kasCountBefore + 1);

      // Find the new entry (last one)
      const lastEntry = kasAfter.body.data[0]; // sorted desc by default
      expect(lastEntry.direction).toBe('keluar');
      expect(Number(lastEntry.amount)).toBe(50000);
      expect(lastEntry.description).toContain('Uang muka');
    });

    it('#P48-B1-07 DEV-PUR-12: Kredit purchase without DP does NOT create kas keluar', async () => {
      const kasBefore = await request(server)
        .get('/api/finance/cash')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      const kasCountBefore = kasBefore.body.meta.total;

      // Kredit purchase with DP=0 and createKasEntry=true → no kas
      await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          invoiceNumber: 'PB-P48-KREDIT-NODP-001',
          purchaseDate: '2026-02-09',
          supplierId: ids.seededSupplierId,
          purchaseType: 'kredit',
          downPayment: 0,
          dueDate: '2026-03-09',
          createKasEntry: true,
          details: [{ productId: p48ProductId, purchasePrice: 5000, quantity: 10 }],
        })
        .expect(201);

      const kasAfter = await request(server)
        .get('/api/finance/cash')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(kasAfter.body.meta.total).toBe(kasCountBefore); // no new entry
    });
  });

  // ===========================================================================
  // Phase 4.8 Batch 2 — Payment Fixes (DEV-PAY-22, DEV-PAY-23)
  // ===========================================================================
  describe('Phase 4.8 Batch 2 — Payment Fixes', () => {
    let p48PayProdId: string;
    let p48PaySupplierId: string;

    it('#P48-B2-setup create test data for payment tests', async () => {
      // Create a product for AP payment tests
      const prodRes = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'P48-PAY-001',
          name: 'Payment Test Product',
          unit: 'PCS',
          prices: [{ priceLevel: 1, sellPrice: 10000 }],
        })
        .expect(201);
      p48PayProdId = prodRes.body.data.id;

      // Create a supplier for AP payment tests
      const supRes = await request(server)
        .post('/api/suppliers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'S-P48-PAY-001',
          name: 'P48 Payment Supplier',
        })
        .expect(201);
      p48PaySupplierId = supRes.body.data.id;
    });

    it('#P48-B2-01 DEV-PAY-22: Batch settlement creates receivablePayment records for each invoice', async () => {
      // Create customer
      const custRes = await request(server)
        .post('/api/customers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'C-P48-BATCH-001',
          name: 'P48 Batch Customer',
          creditLimit: 1000000,
          priceType: 1,
        })
        .expect(201);
      const batchCustId = custRes.body.data.id;

      // Stock product
      await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          invoiceNumber: 'PB-P48-PAY-STOCK',
          purchaseDate: '2026-02-09',
          supplierId: p48PaySupplierId,
          purchaseType: 'tunai',
          details: [{ productId: p48PayProdId, purchasePrice: 5000, quantity: 100 }],
        })
        .expect(201);

      // Create 2 kredit sales LAST MONTH
      const sale1 = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleDate: '2026-01-05',
          paymentType: 'kredit',
          customerId: batchCustId,
          downPayment: 5000,
          items: [{ productId: p48PayProdId, sellPrice: 10000, quantity: 3 }],
        })
        .expect(201);
      // total=30000, DP=5000, outstanding=25000

      const sale2 = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleDate: '2026-01-10',
          paymentType: 'kredit',
          customerId: batchCustId,
          downPayment: 0,
          items: [{ productId: p48PayProdId, sellPrice: 10000, quantity: 2 }],
        })
        .expect(201);
      // total=20000, DP=0, outstanding=20000

      // Count receivable payments before batch settle
      const paymentsBefore = await request(server)
        .get(`/api/payments/receivables?customerId=${batchCustId}&limit=200`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      const paymentCountBefore = paymentsBefore.body.meta.total;

      // Batch settle
      const settleRes = await request(server)
        .post('/api/payments/receivables/batch')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ customerId: batchCustId, paymentDate: '2026-02-09' })
        .expect(201);

      expect(settleRes.body.data.settledInvoices.length).toBe(2);
      expect(settleRes.body.data.totalSettled).toBe(45000); // 25000 + 20000

      // Verify payment records were created
      const paymentsAfter = await request(server)
        .get(`/api/payments/receivables?customerId=${batchCustId}&limit=200`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(paymentsAfter.body.meta.total).toBe(paymentCountBefore + 2);
    });

    it('#P48-B2-02 DEV-PAY-22: Batch settlement payment records have auto-generated receipt numbers', async () => {
      // Create another customer for isolated test
      const custRes = await request(server)
        .post('/api/customers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'C-P48-BATCH-002',
          name: 'P48 Batch Customer 2',
          creditLimit: 1000000,
          priceType: 1,
        })
        .expect(201);
      const batchCustId2 = custRes.body.data.id;

      // Create 1 kredit sale last month
      await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleDate: '2026-01-20',
          paymentType: 'kredit',
          customerId: batchCustId2,
          downPayment: 0,
          items: [{ productId: p48PayProdId, sellPrice: 10000, quantity: 1 }],
        })
        .expect(201);

      // Batch settle
      const settleRes = await request(server)
        .post('/api/payments/receivables/batch')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ customerId: batchCustId2, paymentDate: '2026-02-09' })
        .expect(201);

      expect(settleRes.body.data.settledInvoices.length).toBe(1);
      const inv = settleRes.body.data.settledInvoices[0];
      expect(inv.receiptNumber).toMatch(/^KP-\d{6}\d{4}$/);
      expect(inv.amountSettled).toBe(10000);
    });

    it('#P48-B2-03 DEV-PAY-23: AP payment WITHOUT createKasEntry does NOT create kas keluar', async () => {
      // Create kredit purchase
      const purchRes = await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          invoiceNumber: 'PB-P48-AP-NOKAS',
          purchaseDate: '2026-02-09',
          supplierId: p48PaySupplierId,
          purchaseType: 'kredit',
          dueDate: '2026-03-09',
          details: [{ productId: p48PayProdId, purchasePrice: 5000, quantity: 10 }],
        })
        .expect(201);

      const kasBefore = await request(server)
        .get('/api/finance/cash')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      const kasCountBefore = kasBefore.body.meta.total;

      // AP payment WITHOUT createKasEntry
      await request(server)
        .post('/api/payments/payables')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          purchaseHeaderId: purchRes.body.data.id,
          paymentDate: '2026-02-09',
          amount: 25000,
        })
        .expect(201);

      // No kas entry should be created
      const kasAfter = await request(server)
        .get('/api/finance/cash')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(kasAfter.body.meta.total).toBe(kasCountBefore);
    });

    it('#P48-B2-04 DEV-PAY-23: AP payment WITH createKasEntry=true creates kas keluar', async () => {
      // Create kredit purchase
      const purchRes = await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          invoiceNumber: 'PB-P48-AP-KAS',
          purchaseDate: '2026-02-09',
          supplierId: p48PaySupplierId,
          purchaseType: 'kredit',
          dueDate: '2026-03-09',
          details: [{ productId: p48PayProdId, purchasePrice: 5000, quantity: 10 }],
        })
        .expect(201);

      const kasBefore = await request(server)
        .get('/api/finance/cash')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      const kasCountBefore = kasBefore.body.meta.total;

      // AP payment WITH createKasEntry=true
      await request(server)
        .post('/api/payments/payables')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          purchaseHeaderId: purchRes.body.data.id,
          paymentDate: '2026-02-09',
          amount: 25000,
          createKasEntry: true,
        })
        .expect(201);

      // Kas keluar should be created
      const kasAfter = await request(server)
        .get('/api/finance/cash')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(kasAfter.body.meta.total).toBe(kasCountBefore + 1);

      const lastEntry = kasAfter.body.data[0];
      expect(lastEntry.direction).toBe('keluar');
      expect(Number(lastEntry.amount)).toBe(25000);
      expect(lastEntry.description).toContain('hutang');
    });
  });
});
