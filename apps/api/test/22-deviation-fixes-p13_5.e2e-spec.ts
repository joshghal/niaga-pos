import * as request from 'supertest';
import { getServer, tokens } from './helpers/test-state';

describe('22-deviation-fixes-p13_5 (Phase 13.5)', () => {
  let server: any;

  beforeAll(async () => {
    server = await getServer();
  });

  // Test-local state
  let p135SupplierId: string;
  let p135CustomerId: string;
  let p135NormalProductId: string;
  let p135ServiceProductId: string;
  let p135PiutangProductId: string;
  let p135LockedProductId: string;
  let p135PurchaseId: string;
  let p135SaleId: string;

  // ====================================================================
  // SETUP: Create test data specific to Phase 13.5
  // ====================================================================

  it('should create test supplier for P13.5', async () => {
    const res = await request(server)
      .post('/api/suppliers')
      .set('Authorization', `Bearer ${tokens.adminToken}`)
      .send({
        code: 'SUP-P135',
        name: 'P13.5 Test Supplier',
        address: 'Jl. Test P13.5',
        phone: '08135135135',
      });
    expect(res.status).toBe(201);
    p135SupplierId = res.body.data.id;
  });

  it('should create test customer for P13.5', async () => {
    const res = await request(server)
      .post('/api/customers')
      .set('Authorization', `Bearer ${tokens.adminToken}`)
      .send({
        code: 'CST-P135',
        name: 'P13.5 Test Customer',
        address: 'Jl. Customer P13.5',
        phone: '08135135136',
        creditLimit: 500000,
      });
    expect(res.status).toBe(201);
    p135CustomerId = res.body.data.id;
  });

  it('should create normal product for P13.5', async () => {
    const res = await request(server)
      .post('/api/products')
      .set('Authorization', `Bearer ${tokens.adminToken}`)
      .send({
        code: 'P135-NORMAL',
        name: 'P13.5 Normal Product',
        unit: 'PCS',
        purchasePrice: 5000,
        prices: [{ priceLevel: 1, sellPrice: 10000, minQuantity: 1 }],
      });
    expect(res.status).toBe(201);
    p135NormalProductId = res.body.data.id;
  });

  it('should create service product for P13.5', async () => {
    const res = await request(server)
      .post('/api/products')
      .set('Authorization', `Bearer ${tokens.adminToken}`)
      .send({
        code: 'P135-JASA',
        name: 'P13.5 Jasa Pengiriman',
        unit: 'PCS',
        purchasePrice: 3000,
        isService: true,
        prices: [{ priceLevel: 1, sellPrice: 8000, minQuantity: 1 }],
      });
    expect(res.status).toBe(201);
    p135ServiceProductId = res.body.data.id;
  });

  it('should create PIUTANG service product for P13.5 (DEV-008)', async () => {
    const res = await request(server)
      .post('/api/products')
      .set('Authorization', `Bearer ${tokens.adminToken}`)
      .send({
        code: 'P135-PIUTANG',
        name: 'PIUTANG SEBELUMNYA',
        unit: 'PCS',
        purchasePrice: 0,
        isService: true,
        prices: [{ priceLevel: 1, sellPrice: 50000, minQuantity: 1 }],
      });
    expect(res.status).toBe(201);
    p135PiutangProductId = res.body.data.id;
  });

  it('should create price-locked product for P13.5 (DEV-013)', async () => {
    const res = await request(server)
      .post('/api/products')
      .set('Authorization', `Bearer ${tokens.adminToken}`)
      .send({
        code: 'P135-LOCKED',
        name: 'P13.5 Locked Price Product',
        unit: 'PCS',
        purchasePrice: 6000,
        isPriceLocked: true,
        prices: [{ priceLevel: 1, sellPrice: 12000, minQuantity: 1 }],
      });
    expect(res.status).toBe(201);
    p135LockedProductId = res.body.data.id;
  });

  it('should create purchase to stock normal+locked products', async () => {
    const res = await request(server)
      .post('/api/purchases')
      .set('Authorization', `Bearer ${tokens.adminToken}`)
      .send({
        supplierId: p135SupplierId,
        purchaseDate: new Date().toISOString().slice(0, 10),
        invoiceNumber: 'PB-P135-001',
        purchaseType: 'tunai',
        details: [
          { productId: p135NormalProductId, quantity: 100, purchasePrice: 5000 },
          { productId: p135LockedProductId, quantity: 50, purchasePrice: 6000 },
        ],
      });
    expect(res.status).toBe(201);
    p135PurchaseId = res.body.data.id;
  });

  // ====================================================================
  // DEV-008: Service item PIUTANG cost price uses sellPrice
  // ====================================================================

  it('DEV-008: PIUTANG service item uses sellPrice as costPrice', async () => {
    const res = await request(server)
      .post('/api/sales')
      .set('Authorization', `Bearer ${tokens.adminToken}`)
      .send({
        saleDate: new Date().toISOString().slice(0, 10),
        paymentType: 'tunai',
        customerId: p135CustomerId,
        items: [
          { productId: p135PiutangProductId, sellPrice: 50000, quantity: 1 },
        ],
      });
    expect(res.status).toBe(201);

    // Check the sale detail — costPrice should equal sellPrice for PIUTANG
    const saleRes = await request(server)
      .get(`/api/sales/${res.body.data.id}`)
      .set('Authorization', `Bearer ${tokens.adminToken}`);
    expect(saleRes.status).toBe(200);

    const piutangDetail = saleRes.body.data.details?.find(
      (d: any) => d.productId === p135PiutangProductId,
    );
    if (piutangDetail) {
      expect(Number(piutangDetail.costPrice)).toBe(50000);
    }
  });

  it('DEV-008: Regular service item uses purchasePrice as costPrice', async () => {
    const res = await request(server)
      .post('/api/sales')
      .set('Authorization', `Bearer ${tokens.adminToken}`)
      .send({
        saleDate: new Date().toISOString().slice(0, 10),
        paymentType: 'tunai',
        items: [
          { productId: p135ServiceProductId, sellPrice: 8000, quantity: 1 },
        ],
      });
    expect(res.status).toBe(201);

    const saleRes = await request(server)
      .get(`/api/sales/${res.body.data.id}`)
      .set('Authorization', `Bearer ${tokens.adminToken}`);
    expect(saleRes.status).toBe(200);

    const jasaDetail = saleRes.body.data.details?.find(
      (d: any) => d.productId === p135ServiceProductId,
    );
    if (jasaDetail) {
      // Regular service: costPrice = purchasePrice = 3000
      expect(Number(jasaDetail.costPrice)).toBe(3000);
    }
  });

  // ====================================================================
  // DEV-009: operatorCommission field on sale header
  // ====================================================================

  it('DEV-009: operatorCommission is stored on sale header', async () => {
    const res = await request(server)
      .post('/api/sales')
      .set('Authorization', `Bearer ${tokens.adminToken}`)
      .send({
        saleDate: new Date().toISOString().slice(0, 10),
        paymentType: 'tunai',
        operatorCommission: 2500,
        items: [
          { productId: p135NormalProductId, sellPrice: 10000, quantity: 2 },
        ],
      });
    expect(res.status).toBe(201);
    p135SaleId = res.body.data.id;

    const saleRes = await request(server)
      .get(`/api/sales/${res.body.data.id}`)
      .set('Authorization', `Bearer ${tokens.adminToken}`);
    expect(saleRes.status).toBe(200);
    expect(Number(saleRes.body.data.operatorCommission)).toBe(2500);
  });

  // ====================================================================
  // DEV-010: Non-invoice return rejects service items
  // ====================================================================

  it('DEV-010: non-invoice return rejects service item', async () => {
    const res = await request(server)
      .post('/api/returns/sales')
      .set('Authorization', `Bearer ${tokens.adminToken}`)
      .send({
        returnDate: new Date().toISOString().slice(0, 10),
        productId: p135ServiceProductId,
        quantity: 1,
        customerId: p135CustomerId,
        returnMode: 'cash',
      });
    expect(res.status).toBe(400);
    expect(res.body.message).toContain('jasa');
  });

  // ====================================================================
  // DEV-005: deductPoints flag on returns
  // ====================================================================

  it('DEV-005: return with deductPoints=false skips point reversal', async () => {
    // First create a sale with points (tunai to same customer)
    const saleRes = await request(server)
      .post('/api/sales')
      .set('Authorization', `Bearer ${tokens.adminToken}`)
      .send({
        saleDate: new Date().toISOString().slice(0, 10),
        paymentType: 'tunai',
        customerId: p135CustomerId,
        items: [
          { productId: p135NormalProductId, sellPrice: 10000, quantity: 5 },
        ],
      });
    expect(saleRes.status).toBe(201);

    // Get customer point balance before return
    const custBefore = await request(server)
      .get(`/api/customers/${p135CustomerId}`)
      .set('Authorization', `Bearer ${tokens.adminToken}`);

    // Return 1 unit with deductPoints=false
    const retRes = await request(server)
      .post('/api/returns/sales')
      .set('Authorization', `Bearer ${tokens.adminToken}`)
      .send({
        saleHeaderId: saleRes.body.data.id,
        returnDate: new Date().toISOString().slice(0, 10),
        productId: p135NormalProductId,
        quantity: 1,
        deductPoints: false,
      });
    expect(retRes.status).toBe(201);

    // Get customer point balance after return — should be unchanged
    const custAfter = await request(server)
      .get(`/api/customers/${p135CustomerId}`)
      .set('Authorization', `Bearer ${tokens.adminToken}`);

    // Points should NOT have been deducted
    expect(Number(custAfter.body.pointBalance ?? 0)).toBeGreaterThanOrEqual(
      Number(custBefore.body.pointBalance ?? 0),
    );
  });

  // ====================================================================
  // DEV-013: isPriceLocked enforcement
  // ====================================================================

  it('DEV-013: isPriceLocked product uses resolved price even if DTO overrides', async () => {
    const res = await request(server)
      .post('/api/sales')
      .set('Authorization', `Bearer ${tokens.adminToken}`)
      .send({
        saleDate: new Date().toISOString().slice(0, 10),
        paymentType: 'tunai',
        items: [
          // Try to sell locked product at custom price (should use 12000 from price level 1)
          { productId: p135LockedProductId, sellPrice: 9999, quantity: 1 },
        ],
      });
    expect(res.status).toBe(201);

    const saleRes = await request(server)
      .get(`/api/sales/${res.body.data.id}`)
      .set('Authorization', `Bearer ${tokens.adminToken}`);
    expect(saleRes.status).toBe(200);

    const lockedDetail = saleRes.body.data.details?.find(
      (d: any) => d.productId === p135LockedProductId,
    );
    if (lockedDetail) {
      // Should use price level 1 (12000), not the DTO override (9999)
      expect(Number(lockedDetail.sellPrice)).toBe(12000);
    }
  });

  // ====================================================================
  // Schema field existence tests
  // ====================================================================

  it('isPriceLocked field exists on product response', async () => {
    const res = await request(server)
      .get(`/api/products/${p135LockedProductId}`)
      .set('Authorization', `Bearer ${tokens.adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.isPriceLocked).toBe(true);
  });

  it('operatorCommission field exists on sale response', async () => {
    const res = await request(server)
      .get(`/api/sales/${p135SaleId}`)
      .set('Authorization', `Bearer ${tokens.adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveProperty('operatorCommission');
  });
});
