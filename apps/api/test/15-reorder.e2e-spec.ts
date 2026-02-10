import * as request from 'supertest';
import { getServer, closeApp, tokens, ids } from './helpers/test-state';

describe('15-reorder (Phase 4.13)', () => {
  let server: any;

  beforeAll(async () => {
    server = await getServer();
  });

  afterAll(async () => {
    await closeApp();
  });

  // ===========================================================================
  // Setup: create supplier, products with varying stock levels, purchase + sale
  // ===========================================================================
  let reorderSupplierId: string;
  let lowStockProductId: string;
  let atMinProductId: string;
  let aboveMinProductId: string;
  let noMinProductId: string;
  let serviceProductId: string;
  let purchaseId: string;

  describe('Reorder Setup', () => {
    it('should create supplier for reorder testing', async () => {
      const res = await request(server)
        .post('/api/suppliers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ code: 'S-REORDER-01', name: 'Supplier Reorder Test' })
        .expect(201);
      reorderSupplierId = res.body.data.id;
    });

    it('should create products with varying stock levels', async () => {
      // Low stock product: stock < minStock, has maxStock
      let res = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'REORDER-LOW',
          name: 'Reorder Low Stock',
          unit: 'PCS',
          categoryId: 1,
          purchasePrice: 5000,
          minStock: 20,
          maxStock: 100,
          defaultSupplierId: reorderSupplierId,
          prices: [{ priceLevel: 1, sellPrice: 8000, minQuantity: 0 }],
        })
        .expect(201);
      lowStockProductId = res.body.data.id;

      // At-min product: stock == minStock (should still be included, <= filter)
      res = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'REORDER-ATMIN',
          name: 'Reorder At Min Stock',
          unit: 'PCS',
          categoryId: 1,
          purchasePrice: 3000,
          minStock: 50,
          maxStock: 200,
          prices: [{ priceLevel: 1, sellPrice: 5000, minQuantity: 0 }],
        })
        .expect(201);
      atMinProductId = res.body.data.id;

      // Above-min product: stock > minStock (should NOT appear in suggestions)
      res = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'REORDER-ABOVE',
          name: 'Reorder Above Min Stock',
          unit: 'PCS',
          categoryId: 1,
          purchasePrice: 4000,
          minStock: 10,
          maxStock: 50,
          prices: [{ priceLevel: 1, sellPrice: 6000, minQuantity: 0 }],
        })
        .expect(201);
      aboveMinProductId = res.body.data.id;

      // No minStock product: minStock=0 (should NOT appear unless showAll)
      res = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'REORDER-NOMIN',
          name: 'Reorder No Min Stock',
          unit: 'PCS',
          categoryId: 1,
          purchasePrice: 2000,
          prices: [{ priceLevel: 1, sellPrice: 3500, minQuantity: 0 }],
        })
        .expect(201);
      noMinProductId = res.body.data.id;

      // Service product (should never appear)
      res = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'REORDER-SVC',
          name: 'Reorder Service Product',
          unit: 'PCS',
          isService: true,
          purchasePrice: 0,
          minStock: 10,
          prices: [{ priceLevel: 1, sellPrice: 15000, minQuantity: 0 }],
        })
        .expect(201);
      serviceProductId = res.body.data.id;
    });

    it('should create purchases to seed stock for movement analysis', async () => {
      // Purchase for lowStockProduct: 10 units (below minStock of 20)
      let res = await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          invoiceNumber: 'PB-REORDER-001',
          purchaseDate: '2026-02-01',
          supplierId: reorderSupplierId,
          purchaseType: 'tunai',
          details: [
            { productId: lowStockProductId, purchasePrice: 5000, quantity: 10, sellPrice: 8000 },
          ],
        })
        .expect(201);
      purchaseId = res.body.data.id;

      // Purchase for atMinProduct: exactly 50 units (== minStock)
      await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          invoiceNumber: 'PB-REORDER-002',
          purchaseDate: '2026-02-01',
          supplierId: reorderSupplierId,
          purchaseType: 'tunai',
          details: [
            { productId: atMinProductId, purchasePrice: 3000, quantity: 50, sellPrice: 5000 },
          ],
        })
        .expect(201);

      // Purchase for aboveMinProduct: 30 units (> minStock of 10)
      await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          invoiceNumber: 'PB-REORDER-003',
          purchaseDate: '2026-02-01',
          supplierId: reorderSupplierId,
          purchaseType: 'tunai',
          details: [
            { productId: aboveMinProductId, purchasePrice: 4000, quantity: 30, sellPrice: 6000 },
          ],
        })
        .expect(201);

      // Purchase for noMinProduct: 20 units
      await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          invoiceNumber: 'PB-REORDER-004',
          purchaseDate: '2026-02-01',
          supplierId: reorderSupplierId,
          purchaseType: 'tunai',
          details: [
            { productId: noMinProductId, purchasePrice: 2000, quantity: 20, sellPrice: 3500 },
          ],
        })
        .expect(201);
    });

    it('should create sale for movement analysis data', async () => {
      // Sell 5 of lowStockProduct (stock: 10 -> 5, still below minStock 20)
      await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleDate: '2026-02-05',
          paymentType: 'tunai',
          items: [
            { productId: lowStockProductId, quantity: 5, sellPrice: 8000 },
          ],
        })
        .expect(201);
    });
  });

  // ===========================================================================
  // Suggestions
  // ===========================================================================
  describe('Suggestions', () => {
    it('GET /api/reorder/suggestions — should return only below-minimum products', async () => {
      const res = await request(server)
        .get('/api/reorder/suggestions')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      const data = res.body.data;
      expect(Array.isArray(data)).toBe(true);

      const codes = data.map((r: any) => r.productCode);
      // lowStock (stock=5, min=20) and atMin (stock=50, min=50) should be included
      expect(codes).toContain('REORDER-LOW');
      expect(codes).toContain('REORDER-ATMIN');
      // aboveMin (stock=30, min=10) should NOT be included
      expect(codes).not.toContain('REORDER-ABOVE');
      // noMin (minStock=0) should NOT be included
      expect(codes).not.toContain('REORDER-NOMIN');
      // service product should NOT be included
      expect(codes).not.toContain('REORDER-SVC');

      // Verify shape
      const lowItem = data.find((r: any) => r.productCode === 'REORDER-LOW');
      expect(lowItem.currentStock).toBe(5);
      expect(lowItem.minStock).toBe(20);
      expect(lowItem.maxStock).toBe(100);
      expect(lowItem.supplierCode).toBe('S-REORDER-01');
    });

    it('GET /api/reorder/suggestions?showAll=true — should return all active non-service products', async () => {
      const res = await request(server)
        .get('/api/reorder/suggestions')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .query({ showAll: true })
        .expect(200);

      const codes = res.body.data.map((r: any) => r.productCode);
      expect(codes).toContain('REORDER-LOW');
      expect(codes).toContain('REORDER-ATMIN');
      expect(codes).toContain('REORDER-ABOVE');
      expect(codes).toContain('REORDER-NOMIN');
      // Service product still excluded
      expect(codes).not.toContain('REORDER-SVC');
    });

    it('GET /api/reorder/suggestions?supplierId=X — should filter by supplier', async () => {
      const res = await request(server)
        .get('/api/reorder/suggestions')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .query({ showAll: true, supplierId: reorderSupplierId })
        .expect(200);

      const data = res.body.data;
      // Only lowStockProduct has defaultSupplierId set
      const codes = data.map((r: any) => r.productCode);
      expect(codes).toContain('REORDER-LOW');
      // Products without this supplier should be excluded
      expect(codes).not.toContain('REORDER-ATMIN');
    });
  });

  // ===========================================================================
  // Calculate
  // ===========================================================================
  describe('Calculate', () => {
    it('POST /api/reorder/calculate stockMax — should return maxStock - stockActual', async () => {
      const res = await request(server)
        .post('/api/reorder/calculate')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ method: 'stockMax' })
        .expect(201);

      const data = res.body.data;
      const lowItem = data.find((r: any) => r.productCode === 'REORDER-LOW');
      // maxStock=100, stockActual=5 → orderQty=95
      expect(lowItem).toBeDefined();
      expect(lowItem.orderQty).toBe(95);

      const atMinItem = data.find((r: any) => r.productCode === 'REORDER-ATMIN');
      // maxStock=200, stockActual=50 → orderQty=150
      expect(atMinItem).toBeDefined();
      expect(atMinItem.orderQty).toBe(150);
    });

    it('POST /api/reorder/calculate stockMax — should return 0 for products without maxStock', async () => {
      const res = await request(server)
        .post('/api/reorder/calculate')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ method: 'stockMax', showAll: true })
        .expect(201);

      const noMinItem = res.body.data.find((r: any) => r.productCode === 'REORDER-NOMIN');
      // maxStock=0 → orderQty=0
      expect(noMinItem).toBeDefined();
      expect(noMinItem.orderQty).toBe(0);
    });

    it('POST /api/reorder/calculate movement — should use date-range sales/purchases', async () => {
      const res = await request(server)
        .post('/api/reorder/calculate')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          method: 'movement',
          dateFrom: '2026-02-01',
          dateTo: '2026-02-28',
          showAll: true,
        })
        .expect(201);

      const data = res.body.data;
      const lowItem = data.find((r: any) => r.productCode === 'REORDER-LOW');
      expect(lowItem).toBeDefined();
      // movementIn = 10 (purchased), movementOut = 5 (sold)
      expect(lowItem.movementIn).toBe(10);
      expect(lowItem.movementOut).toBe(5);
      // orderQty = movementOut(5) > stockActual(5) ? 5-5=0 : 0
      expect(lowItem.orderQty).toBe(0);
    });

    it('POST /api/reorder/calculate movement — should reject without dates', async () => {
      await request(server)
        .post('/api/reorder/calculate')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ method: 'movement' })
        .expect(400);
    });
  });

  // ===========================================================================
  // Movement
  // ===========================================================================
  describe('Movement', () => {
    it('GET /api/reorder/movement — should return correct movementIn/movementOut', async () => {
      const res = await request(server)
        .get('/api/reorder/movement')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .query({ dateFrom: '2026-02-01', dateTo: '2026-02-28', showAll: true })
        .expect(200);

      const data = res.body.data;
      const lowItem = data.find((r: any) => r.productCode === 'REORDER-LOW');
      expect(lowItem).toBeDefined();
      expect(lowItem.movementIn).toBe(10);
      expect(lowItem.movementOut).toBe(5);
      expect(lowItem.currentStock).toBe(5);
    });
  });

  // ===========================================================================
  // Save Reorder
  // ===========================================================================
  describe('Save Reorder', () => {
    it('PUT /api/reorder — should update product orderQty, purchasePrice, orderDate', async () => {
      const res = await request(server)
        .put('/api/reorder')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          items: [
            { productId: lowStockProductId, orderQty: 90, purchasePrice: 5500 },
            { productId: atMinProductId, orderQty: 150, purchasePrice: 3200 },
          ],
        })
        .expect(200);

      expect(res.body.count).toBe(2);

      // Verify product was updated
      const prodRes = await request(server)
        .get(`/api/products/${lowStockProductId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      const product = prodRes.body.data || prodRes.body;
      expect(Number(product.orderQty)).toBe(90);
      expect(Number(product.purchasePrice)).toBe(5500);
      expect(product.orderDate).toBeDefined();
    });

    it('PUT /api/reorder — should reject orderQty > maxStock', async () => {
      const res = await request(server)
        .put('/api/reorder')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          items: [
            { productId: lowStockProductId, orderQty: 200, purchasePrice: 5000 },
          ],
        })
        .expect(400);

      expect(res.body.message).toContain('melebihi stok maksimum');
    });

    it('PUT /api/reorder — should ignore items with orderQty=0', async () => {
      const res = await request(server)
        .put('/api/reorder')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          items: [
            { productId: noMinProductId, orderQty: 0, purchasePrice: 2000 },
          ],
        })
        .expect(200);

      expect(res.body.count).toBe(0);
    });
  });

  // ===========================================================================
  // History Report
  // ===========================================================================
  describe('History Report', () => {
    it('GET /api/reorder/history — should return saved orders within date range', async () => {
      const today = new Date().toISOString().slice(0, 10);
      const res = await request(server)
        .get('/api/reorder/history')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .query({ dateFrom: today, dateTo: today })
        .expect(200);

      const data = res.body.data;
      expect(Array.isArray(data)).toBe(true);
      expect(data.length).toBeGreaterThanOrEqual(2);

      const lowItem = data.find((r: any) => r.productCode === 'REORDER-LOW');
      expect(lowItem).toBeDefined();
      expect(lowItem.orderQty).toBe(90);
    });

    it('GET /api/reorder/history — should exclude orderQty=1 (VB6: Pesanan > 1)', async () => {
      // Save a product with orderQty=1
      await request(server)
        .put('/api/reorder')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          items: [
            { productId: aboveMinProductId, orderQty: 1, purchasePrice: 4000 },
          ],
        })
        .expect(200);

      const today = new Date().toISOString().slice(0, 10);
      const res = await request(server)
        .get('/api/reorder/history')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .query({ dateFrom: today, dateTo: today })
        .expect(200);

      const codes = res.body.data.map((r: any) => r.productCode);
      // orderQty=1 should NOT appear (VB6 filter: Pesanan > 1)
      expect(codes).not.toContain('REORDER-ABOVE');
      // orderQty=90 and 150 should still appear
      expect(codes).toContain('REORDER-LOW');
      expect(codes).toContain('REORDER-ATMIN');
    });
  });

  // ===========================================================================
  // RBAC
  // ===========================================================================
  describe('RBAC', () => {
    it('Cashier cannot PUT /api/reorder (403)', async () => {
      await request(server)
        .put('/api/reorder')
        .set('Authorization', `Bearer ${tokens.cashierToken}`)
        .send({
          items: [
            { productId: lowStockProductId, orderQty: 10, purchasePrice: 5000 },
          ],
        })
        .expect(403);
    });
  });
});
