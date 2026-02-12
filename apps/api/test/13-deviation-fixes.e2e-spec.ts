import * as request from 'supertest';
import { getServer, tokens, ids } from './helpers/test-state';

describe('13-deviation-fixes (Phase 4.11)', () => {
  let server: any;

  beforeAll(async () => {
    server = await getServer();
  });

  // ===========================================================================
  // Setup data shared across Phase 4.11 tests
  // ===========================================================================
  let p411SupplierId: string;
  let p411CustomerId: string;
  let p411BranchCustomerId: string;
  let p411ProductId: string;
  let p411ChildProductId: string;
  let p411ParentProductId: string;
  let p411SalesmanId: string;
  let p411UmumSalesmanId: string;

  describe('Phase 4.11 Setup', () => {
    it('should create test supplier', async () => {
      const res = await request(server)
        .post('/api/suppliers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ code: 'S-P411-001', name: 'Supplier P411 Test' })
        .expect(201);
      p411SupplierId = res.body.data.id;
    });

    it('should create test customers (regular + branch)', async () => {
      const res1 = await request(server)
        .post('/api/customers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'C-P411-001',
          name: 'Customer P411 Regular',
          defaultDiscount: 3,
        })
        .expect(201);
      p411CustomerId = res1.body.data.id;

      const res2 = await request(server)
        .post('/api/customers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'C-P411-BRANCH',
          name: 'Customer P411 Branch',
          isBranch: true,
        })
        .expect(201);
      p411BranchCustomerId = res2.body.data.id;
    });

    it('should create parent + child products for packaging test', async () => {
      // Parent product (DUS)
      const parentRes = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'P411-PARENT',
          name: 'P411 Parent DUS',
          unit: 'DUS',
          prices: [{ priceLevel: 1, sellPrice: 60000 }],
        })
        .expect(201);
      p411ParentProductId = parentRes.body.data.id;

      // Child product (PCS, 12 per DUS)
      const childRes = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'P411-CHILD',
          name: 'P411 Child PCS',
          unit: 'PCS',
          parentProductCode: 'P411-PARENT',
          packQuantity: 12,
          prices: [{ priceLevel: 1, sellPrice: 6000 }],
        })
        .expect(201);
      p411ChildProductId = childRes.body.data.id;

      // Standalone product for other tests
      const prodRes = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'P411-PROD',
          name: 'P411 Product',
          unit: 'PCS',
          defaultDiscount: 5,
          prices: [{ priceLevel: 1, sellPrice: 10000 }],
        })
        .expect(201);
      p411ProductId = prodRes.body.data.id;
    });

    it('should create test salesman + UMUM salesman', async () => {
      const res = await request(server)
        .post('/api/salesman')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ code: 'S-P411', name: 'Salesman P411', commissionRate: 2 })
        .expect(201);
      p411SalesmanId = res.body.data.id;

      // Create UMUM salesman (code 0000)
      const umumRes = await request(server)
        .post('/api/salesman')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ code: '0000', name: 'UMUM', commissionRate: 0 })
        .expect(201);
      p411UmumSalesmanId = umumRes.body.data.id;
    });

    it('should stock parent product for packaging/transfer tests', async () => {
      await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          invoiceNumber: 'PB-P411-001',
          purchaseDate: '2026-02-10',
          supplierId: p411SupplierId,
          purchaseType: 'tunai',
          details: [
            {
              productId: p411ParentProductId,
              purchasePrice: 48000,
              quantity: 10,
              sellPrice: 60000,
            },
          ],
        })
        .expect(201);

      // Also stock the standalone product
      await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          invoiceNumber: 'PB-P411-002',
          purchaseDate: '2026-02-10',
          supplierId: p411SupplierId,
          purchaseType: 'tunai',
          details: [
            {
              productId: p411ProductId,
              purchasePrice: 7000,
              quantity: 100,
              sellPrice: 10000,
            },
          ],
        })
        .expect(201);
    });
  });

  // ===========================================================================
  // P0-05: Sale cancel force-deletes payments
  // ===========================================================================
  describe('P0-05: Sale cancel with existing AR payments', () => {
    let kreditSaleId: string;

    it('should create kredit sale', async () => {
      const res = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleDate: '2026-02-10',
          paymentType: 'kredit',
          customerId: p411CustomerId,
          salesmanId: p411SalesmanId,
          downPayment: 5000,
          dueDate: '2026-03-10',
          items: [
            { productId: p411ProductId, sellPrice: 10000, quantity: 5 },
          ],
        })
        .expect(201);
      kreditSaleId = res.body.data.id;
      expect(res.body.data.settlement).toBe('belum_lunas');
    });

    it('should make partial AR payment', async () => {
      await request(server)
        .post('/api/payments/receivables')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleHeaderId: kreditSaleId,
          paymentDate: '2026-02-11',
          amount: 10000,
          paymentMethod: 'tunai',
        })
        .expect(201);
    });

    it('should cancel sale with existing AR payments', async () => {
      const res = await request(server)
        .delete(`/api/sales/${kreditSaleId}/cancel`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ reason: 'P0-05 test cancellation' })
        .expect(200);
      expect(res.body.cancellationNo).toMatch(/^BTL-/);
    });
  });

  // ===========================================================================
  // P0-02: Packaging conversion creates konversi PurchaseHeader
  // ===========================================================================
  describe('P0-02: Packaging conversion creates konversi PurchaseHeader', () => {
    it('should create konversi PurchaseHeader on packaging conversion', async () => {
      // Sell child product (triggers packaging conversion from parent)
      const saleRes = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleDate: '2026-02-10',
          paymentType: 'tunai',
          customerId: p411CustomerId,
          salesmanId: p411SalesmanId,
          items: [
            { productId: p411ChildProductId, sellPrice: 6000, quantity: 5 },
          ],
        })
        .expect(201);
      expect(saleRes.body.data.id).toBeDefined();

      // Verify a PurchaseHeader with type 'konversi' and NK- prefix exists
      const purchasesRes = await request(server)
        .get('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .query({ search: 'NK-' })
        .expect(200);
      const konversiHeaders = purchasesRes.body.data.filter(
        (p: any) => p.purchaseType === 'konversi',
      );
      expect(konversiHeaders.length).toBeGreaterThanOrEqual(1);
      expect(konversiHeaders[0].invoiceNumber).toMatch(/^NK-/);
    });
  });

  // ===========================================================================
  // P0-04: Commission payment has KS- reference number
  // ===========================================================================
  describe('P0-04: Commission payment has KS- reference number', () => {
    it('should create commission payment with KS- referenceNo', async () => {
      const res = await request(server)
        .post('/api/finance/commissions')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          salesmanId: p411SalesmanId,
          paymentDate: '2026-02-10',
          amount: 50000,
        })
        .expect(201);
      expect(res.body.data.referenceNo).toMatch(/^KS-/);
    });
  });

  // ===========================================================================
  // P0-01: AR consolidation via consolidateAr flag
  // ===========================================================================
  describe('P0-01: AR consolidation via consolidateAr flag', () => {
    let unpaidSaleId1: string;
    let unpaidSaleId2: string;

    it('should create 2 kredit sales', async () => {
      const res1 = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleDate: '2026-02-10',
          paymentType: 'kredit',
          customerId: p411CustomerId,
          salesmanId: p411SalesmanId,
          downPayment: 0,
          dueDate: '2026-03-10',
          items: [
            { productId: p411ProductId, sellPrice: 10000, quantity: 2 },
          ],
        })
        .expect(201);
      unpaidSaleId1 = res1.body.data.id;
      expect(res1.body.data.settlement).toBe('belum_lunas');

      const res2 = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleDate: '2026-02-10',
          paymentType: 'kredit',
          customerId: p411CustomerId,
          salesmanId: p411SalesmanId,
          downPayment: 0,
          dueDate: '2026-03-10',
          items: [
            { productId: p411ProductId, sellPrice: 10000, quantity: 3 },
          ],
        })
        .expect(201);
      unpaidSaleId2 = res2.body.data.id;
      expect(res2.body.data.settlement).toBe('belum_lunas');
    });

    it('should consolidate AR with new tunai sale', async () => {
      const res = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleDate: '2026-02-10',
          paymentType: 'tunai',
          customerId: p411CustomerId,
          salesmanId: p411SalesmanId,
          consolidateAr: true,
          items: [
            { productId: p411ProductId, sellPrice: 10000, quantity: 1 },
          ],
        })
        .expect(201);
      expect(res.body.data.settlement).toBe('lunas');

      // Verify old invoices are now lunas
      const inv1 = await request(server)
        .get(`/api/sales/${unpaidSaleId1}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(inv1.body.data.settlement).toBe('lunas');

      const inv2 = await request(server)
        .get(`/api/sales/${unpaidSaleId2}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(inv2.body.data.settlement).toBe('lunas');
    });
  });

  // ===========================================================================
  // P1-01: Purchase with cost > sell price returns warning
  // ===========================================================================
  describe('P1-01: Purchase cost > sell price warning', () => {
    it('should return warning when cost > sell price', async () => {
      // Create a product with low sell price
      const prodRes = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'P411-LOSSY',
          name: 'P411 Lossy Product',
          unit: 'PCS',
          prices: [{ priceLevel: 1, sellPrice: 5000 }],
        })
        .expect(201);
      const lossyProductId = prodRes.body.data.id;

      // Purchase at high price (cost > sell)
      const res = await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          invoiceNumber: 'PB-P411-LOSSY',
          purchaseDate: '2026-02-10',
          supplierId: p411SupplierId,
          purchaseType: 'tunai',
          details: [
            {
              productId: lossyProductId,
              purchasePrice: 8000,
              quantity: 10,
            },
          ],
        })
        .expect(201);
      // Response should have warnings array
      expect(res.body.data.warnings).toBeDefined();
      expect(res.body.data.warnings.length).toBeGreaterThan(0);
      expect(res.body.data.warnings[0]).toContain('lebih rendah dari harga pokok');
    });
  });

  // ===========================================================================
  // P1-04: Product discount takes precedence over customer discount
  // ===========================================================================
  describe('P1-04: Product discount precedence', () => {
    it('should apply product defaultDiscount (5%) over customer defaultDiscount (3%)', async () => {
      // p411ProductId has defaultDiscount=5, p411CustomerId has defaultDiscount=3
      const res = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleDate: '2026-02-10',
          paymentType: 'tunai',
          customerId: p411CustomerId,
          salesmanId: p411SalesmanId,
          items: [
            { productId: p411ProductId, sellPrice: 10000, quantity: 1 },
            // No explicit discountPct — should use product's 5%, not customer's 3%
          ],
        })
        .expect(201);

      // Total should be 10000 * (1 - 5/100) = 9500
      expect(Number(res.body.data.total)).toBe(9500);
    });
  });

  // ===========================================================================
  // P1-03: Product delete clears child packaging refs
  // ===========================================================================
  describe('P1-03: Product delete clears child packaging refs', () => {
    let p411Parent2Id: string;
    let p411Child2Id: string;

    it('should create parent + child products', async () => {
      const parentRes = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'P411-PAR2',
          name: 'P411 Parent 2',
          unit: 'DUS',
          prices: [{ priceLevel: 1, sellPrice: 50000 }],
        })
        .expect(201);
      p411Parent2Id = parentRes.body.data.id;

      const childRes = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'P411-CHD2',
          name: 'P411 Child 2',
          unit: 'PCS',
          parentProductCode: 'P411-PAR2',
          packQuantity: 10,
          prices: [{ priceLevel: 1, sellPrice: 6000 }],
        })
        .expect(201);
      p411Child2Id = childRes.body.data.id;
    });

    it('should clear child packaging refs when parent is deactivated', async () => {
      // Deactivate parent
      await request(server)
        .delete(`/api/products/${p411Parent2Id}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      // Verify child's parentProductCode is null
      const childRes = await request(server)
        .get(`/api/products/${p411Child2Id}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(childRes.body.data.parentProductCode).toBeNull();
      expect(Number(childRes.body.data.packQuantity)).toBe(1);
    });
  });

  // ===========================================================================
  // P1-05: Transfer to non-branch customer rejected
  // ===========================================================================
  describe('P1-05: Transfer branch customer validation', () => {
    it('should reject transfer to non-branch customer', async () => {
      const res = await request(server)
        .post('/api/inventory/transfers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          transferDate: '2026-02-10',
          destinationCustomerId: p411CustomerId, // NOT a branch customer
          items: [
            { productId: p411ProductId, quantity: 1 },
          ],
        })
        .expect(400);
      expect(res.body.message).toContain('bukan cabang');
    });

    it('should accept transfer to branch customer', async () => {
      const res = await request(server)
        .post('/api/inventory/transfers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          transferDate: '2026-02-10',
          destinationCustomerId: p411BranchCustomerId,
          items: [
            { productId: p411ProductId, quantity: 1 },
          ],
        })
        .expect(201);
      expect(res.body.data.transferNumber).toBeDefined();
    });
  });

  // ===========================================================================
  // P1-06: Transfer with sell price < purchase price rejected
  // ===========================================================================
  describe('P1-06: Transfer sell price validation', () => {
    it('should reject transfer when sell price < purchase price', async () => {
      // Create a product with sell price < purchase price
      const prodRes = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'P411-LOWSELL',
          name: 'P411 Low Sell Price',
          unit: 'PCS',
          prices: [{ priceLevel: 1, sellPrice: 3000 }],
        })
        .expect(201);
      const lowSellProductId = prodRes.body.data.id;

      // Stock the product at a higher purchase price
      await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          invoiceNumber: 'PB-P411-LOWSELL',
          purchaseDate: '2026-02-10',
          supplierId: p411SupplierId,
          purchaseType: 'tunai',
          details: [
            {
              productId: lowSellProductId,
              purchasePrice: 5000,
              quantity: 10,
            },
          ],
        })
        .expect(201);

      // Attempt transfer — should fail because sellPrice (3000) < purchasePrice (5000)
      const res = await request(server)
        .post('/api/inventory/transfers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          transferDate: '2026-02-10',
          destinationCustomerId: p411BranchCustomerId,
          items: [
            { productId: lowSellProductId, quantity: 1 },
          ],
        })
        .expect(400);
      expect(res.body.message).toContain('lebih rendah dari harga beli');
    });
  });

  // ===========================================================================
  // P2-03: Sale notes limited to 200 chars (DTO) + truncated to 100 in service
  // ===========================================================================
  describe('P2-03: Sale notes MaxLength(200)', () => {
    it('should reject sale with notes > 200 chars', async () => {
      const longNotes = 'A'.repeat(201);
      const res = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleDate: '2026-02-10',
          paymentType: 'tunai',
          customerId: p411CustomerId,
          salesmanId: p411SalesmanId,
          notes: longNotes,
          items: [
            { productId: p411ProductId, sellPrice: 10000, quantity: 1 },
          ],
        })
        .expect(400);
      expect(res.body.message).toBeDefined();
    });
  });

  // ===========================================================================
  // P2-05: Sale without salesman defaults to "0000"
  // ===========================================================================
  describe('P2-05: Default salesman 0000', () => {
    it('should default to UMUM salesman when salesmanId not provided', async () => {
      const res = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleDate: '2026-02-10',
          paymentType: 'tunai',
          customerId: p411CustomerId,
          items: [
            { productId: p411ProductId, sellPrice: 10000, quantity: 1 },
          ],
        })
        .expect(201);
      // Salesman should be the UMUM (0000) salesman
      expect(res.body.data.salesman).toBeDefined();
      expect(res.body.data.salesman.code).toBe('0000');
    });
  });

  // ===========================================================================
  // P2-06: UMUM salesman cannot be deleted
  // ===========================================================================
  describe('P2-06: UMUM salesman delete protection', () => {
    it('should reject deletion of UMUM salesman', async () => {
      const res = await request(server)
        .delete(`/api/salesman/${p411UmumSalesmanId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(400);
      expect(res.body.message).toContain('UMUM tidak bisa dihapus');
    });
  });

  // ===========================================================================
  // P2-07: Category with customers cannot be deleted
  // ===========================================================================
  describe('P2-07: Category delete guard for customer type', () => {
    let p411CategoryId: number;

    it('should create category and customer using it', async () => {
      const catRes = await request(server)
        .post('/api/categories')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ code: 'CAT-P411', name: 'Category P411' })
        .expect(201);
      p411CategoryId = catRes.body.data.id;

      // Create customer using this category name
      await request(server)
        .post('/api/customers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'C-P411-CAT',
          name: 'Customer P411 Category Test',
          category: 'Category P411',
        })
        .expect(201);
    });

    it('should reject category deletion when customers use it', async () => {
      const res = await request(server)
        .delete(`/api/categories/${p411CategoryId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(409);
      expect(res.body.message).toContain('digunakan oleh');
      expect(res.body.message).toContain('pelanggan');
    });
  });
});
