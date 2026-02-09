import * as request from 'supertest';
import { getServer, tokens, ids } from './helpers/test-state';

describe('10-validation-fixes', () => {
  let server: any;

  beforeAll(async () => {
    server = await getServer();
  });

  // ====================================================================
  // Phase 4.6 Batch 1 — Simple Validations
  // ====================================================================
  describe('Phase 4.6 Batch 1 — Simple Validations', () => {
    let b1ProductId: string;
    let b1SupplierId: string;
    let b1CustomerId: string;

    it('#B1-01 Setup: create product + purchase for FIFO stock', async () => {
      const prodRes = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ code: 'B1-PROD-001', name: 'Batch1 Test Product', unit: 'PCS' })
        .expect(201);
      b1ProductId = prodRes.body.data.id;

      b1SupplierId = ids.seededSupplierId;

      await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          invoiceNumber: 'PB-B1-001',
          purchaseDate: '2026-02-09',
          supplierId: b1SupplierId,
          purchaseType: 'tunai',
          details: [{ productId: b1ProductId, purchasePrice: 5000, quantity: 100 }],
        })
        .expect(201);

      const custRes = await request(server)
        .post('/api/customers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ code: 'C-B1-001', name: 'Customer Batch1', priceType: 1, creditLimit: 1000000 })
        .expect(201);
      b1CustomerId = custRes.body.data.id;
    });

    it('#B1-02 should reject kredit sale when DP >= total (DEV-SALE-05)', async () => {
      const res = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleDate: '2026-02-09',
          paymentType: 'kredit',
          customerId: b1CustomerId,
          downPayment: 50000,
          items: [{ productId: b1ProductId, sellPrice: 10000, quantity: 5 }],
        })
        .expect(400);
      expect(res.body.message).toContain('DP');
    });

    it('#B1-03 should reject duplicate receivable giro number (MISS-PAY-03)', async () => {
      await request(server)
        .post('/api/payments/giros/receivables')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          giroNumber: 'GIRO-B1-UNIQUE-001',
          customerId: b1CustomerId,
          amount: 100000,
          dueDate: '2026-03-01',
        })
        .expect(201);
      const res = await request(server)
        .post('/api/payments/giros/receivables')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          giroNumber: 'GIRO-B1-UNIQUE-001',
          customerId: b1CustomerId,
          amount: 50000,
          dueDate: '2026-03-15',
        })
        .expect(409);
      expect(res.body.message).toContain('giro');
    });

    it('#B1-04 should reject duplicate payable giro number (MISS-PAY-03)', async () => {
      await request(server)
        .post('/api/payments/giros/payables')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          giroNumber: 'GIRO-B1-PAY-UNIQUE-001',
          supplierId: b1SupplierId,
          amount: 200000,
          dueDate: '2026-03-01',
        })
        .expect(201);
      const res = await request(server)
        .post('/api/payments/giros/payables')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          giroNumber: 'GIRO-B1-PAY-UNIQUE-001',
          supplierId: b1SupplierId,
          amount: 100000,
          dueDate: '2026-04-01',
        })
        .expect(409);
      expect(res.body.message).toContain('giro');
    });

    it('#B1-05 should reject deleting customer with sales history (DEV-CUST-02)', async () => {
      const custRes = await request(server)
        .post('/api/customers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ code: 'C-B1-DEL', name: 'Customer To Delete', priceType: 1 })
        .expect(201);
      const custId = custRes.body.data.id;

      await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleDate: '2026-02-09',
          paymentType: 'tunai',
          customerId: custId,
          items: [{ productId: b1ProductId, sellPrice: 10000, quantity: 1 }],
        })
        .expect(201);

      const res = await request(server)
        .delete(`/api/customers/${custId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(409);
      expect(res.body.message).toContain('transaksi');
    });

    it('#B1-06 should accept product with defaultDiscount (DEV-PROD-02)', async () => {
      const res = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'B1-DISC-PROD',
          name: 'Product With Discount',
          unit: 'PCS',
          defaultDiscount: 5.5,
        })
        .expect(201);
      expect(Number(res.body.data.defaultDiscount)).toBe(5.5);
    });

    it('#B1-07 should reject non-invoice return with insufficient FIFO stock (DEV-PRET-01)', async () => {
      const prodRes = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ code: 'B1-NOSTOCK', name: 'No Stock Product', unit: 'PCS' })
        .expect(201);
      const noStockId = prodRes.body.data.id;

      const res = await request(server)
        .post('/api/returns/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          returnDate: '2026-02-09',
          productId: noStockId,
          supplierId: b1SupplierId,
          quantity: 10,
        })
        .expect(400);
      expect(res.body.message).toContain('Stok FIFO tidak cukup');
    });

    it('#B1-08 should decrement supplier totalPurchases on purchase return (DEV-PRET-05)', async () => {
      const supBefore = await request(server)
        .get(`/api/suppliers/${b1SupplierId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      const totalBefore = Number(supBefore.body.totalPurchases);

      const returnRes = await request(server)
        .post('/api/returns/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          returnDate: '2026-02-09',
          productId: b1ProductId,
          supplierId: b1SupplierId,
          quantity: 5,
          purchasePrice: 5000,
        })
        .expect(201);
      const returnValue = Number(returnRes.body.data.returnValue);

      const supAfter = await request(server)
        .get(`/api/suppliers/${b1SupplierId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(Number(supAfter.body.totalPurchases)).toBe(totalBefore - returnValue);
    });

    it('#B1-09 should create redemption without notes (DEV-FIN-25)', async () => {
      await request(server)
        .post(`/api/loyalty/points/${b1CustomerId}/add`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ points: 100 })
        .expect(200);

      const res = await request(server)
        .post('/api/loyalty/redemptions')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          customerId: b1CustomerId,
          redemptionDate: '2026-02-09',
          pointsRedeemed: 10,
        })
        .expect(201);
      expect(res.body.data).toHaveProperty('referenceNo');
    });
  });

  // ====================================================================
  // Phase 4.6 Batch 2 — Returns Fixes
  // ====================================================================
  describe('Phase 4.6 Batch 2 — Returns Fixes', () => {
    let b2ProductId: string;
    let b2SaleId: string;

    it('#B2-01 Setup: create product + purchase + sale with tax and discount', async () => {
      // Create product
      const prodRes = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ code: 'B2-PROD-001', name: 'Batch2 Return Product', unit: 'PCS' })
        .expect(201);
      b2ProductId = prodRes.body.data.id;

      // Purchase to add FIFO stock
      await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          invoiceNumber: 'PB-B2-001',
          purchaseDate: '2026-02-09',
          supplierId: ids.seededSupplierId,
          purchaseType: 'tunai',
          details: [{ productId: b2ProductId, purchasePrice: 5000, quantity: 50 }],
        })
        .expect(201);

      // Sale with tax and discount
      const saleRes = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleDate: '2026-02-09',
          paymentType: 'tunai',
          customerId: ids.seededCustomerId,
          items: [{ productId: b2ProductId, sellPrice: 10000, quantity: 10, taxPct: 10, discountPct: 5 }],
        })
        .expect(201);
      b2SaleId = saleRes.body.data.id;
    });

    it('#B2-02 should include tax in sale return value calculation (DEV-SRET-08)', async () => {
      // Return 2 units of product that was sold at 10000 with 5% disc + 10% tax
      // Expected: 10000 * 2 * (1 - 0.05) * (1 + 0.10) = 20000 * 0.95 * 1.10 = 20900
      const res = await request(server)
        .post('/api/returns/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleHeaderId: b2SaleId,
          returnDate: '2026-02-09',
          productId: b2ProductId,
          quantity: 2,
        })
        .expect(201);

      expect(Number(res.body.data.returnValue)).toBeCloseTo(20900, 0);
    });

    it('#B2-03 should update SaleDetail.returnQty after sale return (DEV-SRET-05)', async () => {
      // After the return in B2-02, check the SaleDetail's returnQty
      // We need to get the sale details — use a direct GET on the sale
      const saleRes = await request(server)
        .get(`/api/sales/${b2SaleId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      // Find the detail for our product - the sale details should have returnQty updated
      const detail = saleRes.body.data.details.find((d: any) => d.productId === b2ProductId);
      // We returned 2 units total
      expect(detail.returnQty).toBe(2);
    });
  });

  // ====================================================================
  // Phase 4.6 Batch 3 — Sales Engine Fixes
  // ====================================================================
  describe('Phase 4.6 Batch 3 — Sales Engine Fixes', () => {
    let b3ProductId: string;
    let b3SalesmanId: string;

    it('#B3-01 Setup: create product + purchase + salesman with commissionRate', async () => {
      const prodRes = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ code: 'B3-PROD-001', name: 'Batch3 Product', unit: 'PCS' })
        .expect(201);
      b3ProductId = prodRes.body.data.id;

      await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          invoiceNumber: 'PB-B3-001',
          purchaseDate: '2026-02-09',
          supplierId: ids.seededSupplierId,
          purchaseType: 'tunai',
          details: [{ productId: b3ProductId, purchasePrice: 5000, quantity: 100 }],
        })
        .expect(201);

      const salesmanRes = await request(server)
        .post('/api/salesman')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ code: 'SM-B3-01', name: 'Salesman Batch3', commissionRate: 2.5 })
        .expect(201);
      b3SalesmanId = salesmanRes.body.data.id;
    });

    it('#B3-02 should use salesman commissionRate for sale (DEV-SALE-09)', async () => {
      const res = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleDate: '2026-02-09',
          paymentType: 'tunai',
          customerId: ids.seededCustomerId,
          salesmanId: b3SalesmanId,
          items: [{ productId: b3ProductId, sellPrice: 10000, quantity: 5 }],
        })
        .expect(201);

      // SaleHeader.commission should reflect the salesman's commissionRate (2.5)
      expect(Number(res.body.data.commission)).toBe(2.5);
    });

    it('#B3-03 should store 0 commission when salesman has no rate (DEV-SALE-09)', async () => {
      // Create salesman with 0 rate
      const smRes = await request(server)
        .post('/api/salesman')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ code: 'SM-B3-02', name: 'Zero Rate SM' })
        .expect(201);

      const res = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleDate: '2026-02-09',
          paymentType: 'tunai',
          customerId: ids.seededCustomerId,
          salesmanId: smRes.body.data.id,
          items: [{ productId: b3ProductId, sellPrice: 10000, quantity: 2 }],
        })
        .expect(201);

      expect(Number(res.body.data.commission)).toBe(0);
    });

    it('#B3-04 should ignore header-level discount (item-level only) (DEV-SALE-16)', async () => {
      // Send a sale with header discount=10 and taxRate=5
      // These should be IGNORED — total should only reflect item prices
      const res = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleDate: '2026-02-09',
          paymentType: 'tunai',
          customerId: ids.seededCustomerId,
          discount: 10,    // header discount — should be ignored
          taxRate: 5,       // header tax — should be ignored
          items: [{ productId: b3ProductId, sellPrice: 10000, quantity: 3 }],
        })
        .expect(201);

      // Total should be 30000 (no header discount/tax applied)
      expect(Number(res.body.data.total)).toBe(30000);
    });
  });

  // ====================================================================
  // Phase 4.6 Batch 4 — Purchases Fixes
  // ====================================================================
  describe('Phase 4.6 Batch 4 — Purchases Fixes', () => {
    let b4ProductId: string;
    let b4SupplierId: string;

    it('#B4-01 Setup: create dedicated supplier + product', async () => {
      // Create a dedicated supplier to isolate AP calculations
      const supRes = await request(server)
        .post('/api/suppliers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ code: 'SUP-B4-001', name: 'Batch4 Supplier' })
        .expect(201);
      b4SupplierId = supRes.body.data.id;

      const prodRes = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ code: 'B4-PROD-001', name: 'Batch4 Product', unit: 'PCS' })
        .expect(201);
      b4ProductId = prodRes.body.data.id;
    });

    it('#B4-02 should calculate supplier AP as SUM of unpaid invoices (DEV-PUR-01)', async () => {
      // Make first kredit purchase: total = 100,000
      await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          invoiceNumber: 'PB-B4-001',
          purchaseDate: '2026-02-09',
          supplierId: b4SupplierId,
          purchaseType: 'kredit',
          dueDate: '2026-03-09',
          details: [{ productId: b4ProductId, purchasePrice: 10000, quantity: 10 }],
        })
        .expect(201);

      // Check supplier AP
      const sup1 = await request(server)
        .get(`/api/suppliers/${b4SupplierId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(Number(sup1.body.outstandingAp)).toBe(100000);

      // Make second kredit purchase: total = 50,000
      await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          invoiceNumber: 'PB-B4-002',
          purchaseDate: '2026-02-09',
          supplierId: b4SupplierId,
          purchaseType: 'kredit',
          dueDate: '2026-03-09',
          details: [{ productId: b4ProductId, purchasePrice: 10000, quantity: 5 }],
        })
        .expect(201);

      // AP should be SUM: 100,000 + 50,000 = 150,000
      const sup2 = await request(server)
        .get(`/api/suppliers/${b4SupplierId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(Number(sup2.body.outstandingAp)).toBe(150000);
    });

    it('#B4-03 should not convert when no packaging hierarchy exists (DEV-PUR-06)', async () => {
      // Regular product with no parent/child — purchase should work normally
      const prodRes = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ code: 'B4-NOPACK', name: 'No Packaging Product', unit: 'PCS' })
        .expect(201);

      const res = await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          invoiceNumber: 'PB-B4-003',
          purchaseDate: '2026-02-09',
          supplierId: b4SupplierId,
          purchaseType: 'tunai',
          details: [{ productId: prodRes.body.data.id, purchasePrice: 1000, quantity: 10 }],
        })
        .expect(201);

      // Product stock should be 10 (no conversion happened)
      const prod = await request(server)
        .get(`/api/products/${prodRes.body.data.id}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(Number(prod.body.data.stockActual)).toBe(10);
    });

    it('#B4-04 should handle kredit purchase with down payment in SUM-based AP (DEV-PUR-01)', async () => {
      // Create another supplier to isolate this test
      const supRes = await request(server)
        .post('/api/suppliers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ code: 'SUP-B4-002', name: 'Batch4 Supplier DP' })
        .expect(201);
      const dpSupplierId = supRes.body.data.id;

      // Kredit purchase with down payment: total = 100,000, DP = 30,000
      await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          invoiceNumber: 'PB-B4-004',
          purchaseDate: '2026-02-09',
          supplierId: dpSupplierId,
          purchaseType: 'kredit',
          dueDate: '2026-03-09',
          downPayment: 30000,
          details: [{ productId: b4ProductId, purchasePrice: 10000, quantity: 10 }],
        })
        .expect(201);

      // AP should be total - downPayment = 100,000 - 30,000 = 70,000
      const sup = await request(server)
        .get(`/api/suppliers/${dpSupplierId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(Number(sup.body.outstandingAp)).toBe(70000);
    });
  });

  // ====================================================================
  // Phase 4.6 Batch 5 — Payments + Finance Fixes
  // ====================================================================
  describe('Phase 4.6 Batch 5 — Payments + Finance Fixes', () => {
    let b5ProductId: string;
    let b5CustomerId: string;
    let b5SaleId: string;

    it('#B5-01 Setup: create product + purchase + kredit sale', async () => {
      const prodRes = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ code: 'B5-PROD-001', name: 'Batch5 Product', unit: 'PCS' })
        .expect(201);
      b5ProductId = prodRes.body.data.id;

      await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          invoiceNumber: 'PB-B5-001',
          purchaseDate: '2026-02-09',
          supplierId: ids.seededSupplierId,
          purchaseType: 'tunai',
          details: [{ productId: b5ProductId, purchasePrice: 5000, quantity: 50 }],
        })
        .expect(201);

      // Create customer for this batch
      const custRes = await request(server)
        .post('/api/customers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ code: 'C-B5-001', name: 'Customer Batch5', priceType: 1, creditLimit: 500000 })
        .expect(201);
      b5CustomerId = custRes.body.data.id;

      // Create kredit sale: total = 50000, DP = 10000
      const saleRes = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleDate: '2026-02-09',
          paymentType: 'kredit',
          customerId: b5CustomerId,
          downPayment: 10000,
          dueDate: '2026-03-09',
          items: [{ productId: b5ProductId, sellPrice: 10000, quantity: 5 }],
        })
        .expect(201);
      b5SaleId = saleRes.body.data.id;
    });

    it('#B5-02 should correctly settle invoice to lunas after giro clears remaining (DEV-PAY-15)', async () => {
      // Create giro for remaining amount (50000 - 10000 DP = 40000)
      const giroRes = await request(server)
        .post('/api/payments/giros/receivables')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          giroNumber: 'GIRO-B5-001',
          customerId: b5CustomerId,
          amount: 40000,
          dueDate: '2026-03-01',
          saleHeaderId: b5SaleId,
        })
        .expect(201);

      // Clear the giro
      await request(server)
        .patch(`/api/payments/giros/receivables/${giroRes.body.data.id}/clear`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      // Check if sale is now lunas
      const saleRes = await request(server)
        .get(`/api/sales/${b5SaleId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(saleRes.body.data.settlement).toBe('lunas');
    });

    it('#B5-03 should return createdAt on giro creation (DEV-PAY-20)', async () => {
      const res = await request(server)
        .post('/api/payments/giros/receivables')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          giroNumber: 'GIRO-B5-DATE-001',
          customerId: b5CustomerId,
          amount: 10000,
          dueDate: '2026-04-01',
        })
        .expect(201);
      expect(res.body.data).toHaveProperty('createdAt');
    });

    it('#B5-04 should store hasKasEntry=true when expense creates kas entry (DEV-FIN-07)', async () => {
      const res = await request(server)
        .post('/api/finance/expenses')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          expenseDate: '2026-02-09',
          description: 'B5 Test Expense',
          amount: 25000,
          category: 'operasional',
          createKasEntry: true,
        })
        .expect(201);

      // Check hasKasEntry
      expect(res.body.data.hasKasEntry).toBe(true);
    });
  });

  // ====================================================================
  // PHASE 4.6 BATCH 6 — Finance + Loyalty Fixes
  // ====================================================================
  describe('Phase 4.6 Batch 6 — Finance + Loyalty Fixes', () => {
    // ------------------------------------------------------------------
    // DEV-FIN-12: Validate deposit balance consistency
    // ------------------------------------------------------------------
    let b6CustomerId: string;

    it('#B6-setup create dedicated customer for batch 6 tests', async () => {
      const res = await request(server)
        .post('/api/customers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ code: 'B6-DEP', name: 'Batch 6 Deposit Customer' })
        .expect(201);
      b6CustomerId = res.body.data.id;
    });

    it('#B6-01 should update Customer.depositBalance atomically on deposit credit (DEV-FIN-12)', async () => {
      // Credit 150000
      await request(server)
        .post('/api/finance/customer-deposits')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          depositDate: '2026-02-09',
          customerId: b6CustomerId,
          creditAmount: 150000,
          source: 'B6 test credit',
        })
        .expect(201);

      // Verify Customer.depositBalance matches credited amount
      const custRes = await request(server)
        .get(`/api/customers/${b6CustomerId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(Number(custRes.body.depositBalance)).toBe(150000);

      // Also verify via deposit endpoint (SUM consistency)
      const depRes = await request(server)
        .get(`/api/finance/customer-deposits/${b6CustomerId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(depRes.body.balance).toBe(150000);
    });

    it('#B6-02 should maintain consistent depositBalance = SUM(credit-debit) (DEV-FIN-12)', async () => {
      // Credit another 100000 (total credit = 250000)
      await request(server)
        .post('/api/finance/customer-deposits')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          depositDate: '2026-02-09',
          customerId: b6CustomerId,
          creditAmount: 100000,
          source: 'B6 test credit 2',
        })
        .expect(201);

      // Debit 80000 (net = 250000 - 80000 = 170000)
      await request(server)
        .post('/api/finance/customer-deposits')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          depositDate: '2026-02-09',
          customerId: b6CustomerId,
          debitAmount: 80000,
          notes: 'B6 test debit',
        })
        .expect(201);

      // Verify Customer.depositBalance = 170000
      const custRes = await request(server)
        .get(`/api/customers/${b6CustomerId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(Number(custRes.body.depositBalance)).toBe(170000);

      // Verify deposit endpoint SUM also = 170000
      const depRes = await request(server)
        .get(`/api/finance/customer-deposits/${b6CustomerId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(depRes.body.balance).toBe(170000);
    });

    // ------------------------------------------------------------------
    // DEV-FIN-24: Store balanceBefore/After on point redemption
    // ------------------------------------------------------------------
    let b6LoyCustomerId: string;

    it('#B6-setup-loy create dedicated customer for loyalty test', async () => {
      const res = await request(server)
        .post('/api/customers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ code: 'B6-LOY', name: 'Batch 6 Loyalty Customer' })
        .expect(201);
      b6LoyCustomerId = res.body.data.id;
    });

    it('#B6-03 should store balanceBefore and balanceAfter on point redemption (DEV-FIN-24)', async () => {
      // Add 500 points
      await request(server)
        .post(`/api/loyalty/points/${b6LoyCustomerId}/add`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ points: 500 })
        .expect(200);

      // Verify balance is 500
      const balRes = await request(server)
        .get(`/api/loyalty/points/${b6LoyCustomerId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(balRes.body.balance).toBe(500);

      // Redeem 200 points
      const redRes = await request(server)
        .post('/api/loyalty/redemptions')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          customerId: b6LoyCustomerId,
          redemptionDate: '2026-02-09',
          pointsRedeemed: 200,
          notes: 'B6 redemption test',
        })
        .expect(201);

      // Verify balanceBefore=500 and balanceAfter=300 on the redemption record
      expect(redRes.body.data.balanceBefore).toBe(500);
      expect(redRes.body.data.balanceAfter).toBe(300);

      // Also verify actual balance is 300
      const balAfter = await request(server)
        .get(`/api/loyalty/points/${b6LoyCustomerId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(balAfter.body.balance).toBe(300);
    });
  });

  // ====================================================================
  // PHASE 4.6 BATCH 7 — Inventory Fixes
  // ====================================================================
  describe('Phase 4.6 Batch 7 — Inventory Fixes', () => {
    let b7ProductId: string;
    let b7ProductNoPrice: string;
    let b7SupplierId: string;
    let b7PurchaseInvoice: string;
    let b7ProductForAdj: string;

    it('#B7-01 Setup: create products, supplier, purchase for FIFO stock', async () => {
      // Use existing seeded supplier
      b7SupplierId = ids.seededSupplierId;

      // Create product WITH sell price (price level 1)
      const prodRes = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'B7-PROD-001',
          name: 'Batch7 Transfer Product',
          unit: 'PCS',
          prices: [{ priceLevel: 1, sellPrice: 15000 }],
        })
        .expect(201);
      b7ProductId = prodRes.body.data.id;

      // Create product WITHOUT sell price (no prices at all)
      const noPriceRes = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'B7-PROD-NOPRICE',
          name: 'Batch7 No Price Product',
          unit: 'PCS',
        })
        .expect(201);
      b7ProductNoPrice = noPriceRes.body.data.id;

      // Create product for adjustment test
      const adjProdRes = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'B7-PROD-ADJ',
          name: 'Batch7 Adjustment Product',
          unit: 'PCS',
          purchasePrice: 8000,
        })
        .expect(201);
      b7ProductForAdj = adjProdRes.body.data.id;

      // Create purchase for b7ProductId (FIFO stock)
      b7PurchaseInvoice = 'PB-B7-001';
      await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          invoiceNumber: b7PurchaseInvoice,
          purchaseDate: '2026-02-09',
          supplierId: b7SupplierId,
          purchaseType: 'tunai',
          details: [{ productId: b7ProductId, purchasePrice: 10000, quantity: 50 }],
        })
        .expect(201);

      // Create purchase for b7ProductNoPrice (FIFO stock for testing)
      await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          invoiceNumber: 'PB-B7-002',
          purchaseDate: '2026-02-09',
          supplierId: b7SupplierId,
          purchaseType: 'tunai',
          details: [{ productId: b7ProductNoPrice, purchasePrice: 5000, quantity: 30 }],
        })
        .expect(201);

      // Create purchase for b7ProductForAdj (FIFO stock for adjustment tests)
      await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          invoiceNumber: 'PB-B7-003',
          purchaseDate: '2026-02-09',
          supplierId: b7SupplierId,
          purchaseType: 'tunai',
          details: [{ productId: b7ProductForAdj, purchasePrice: 8000, quantity: 100 }],
        })
        .expect(201);
    });

    // ----------------------------------------------------------------
    // DEV-INV-09: Validate sell price before transfer
    // ----------------------------------------------------------------
    it('#B7-02 should reject transfer when product has no sell price (DEV-INV-09)', async () => {
      const res = await request(server)
        .post('/api/inventory/transfers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          transferDate: '2026-02-09',
          destination: 'Gudang Test',
          items: [{ productId: b7ProductNoPrice, quantity: 5 }],
        })
        .expect(400);

      expect(res.body.statusCode).toBe(400);
      expect(res.body.message).toContain('harga jual');
    });

    // ----------------------------------------------------------------
    // DEV-INV-08: Store sellPrice + sourcePurchaseInvoice on transfer detail
    // ----------------------------------------------------------------
    it('#B7-03 should store sellPrice on transfer detail (DEV-INV-08)', async () => {
      const res = await request(server)
        .post('/api/inventory/transfers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          transferDate: '2026-02-09',
          destination: 'Gudang Cabang',
          items: [{ productId: b7ProductId, quantity: 3 }],
        })
        .expect(201);

      expect(res.body.data.details).toHaveLength(1);
      expect(Number(res.body.data.details[0].sellPrice)).toBe(15000);
    });

    it('#B7-04 should store sourcePurchaseInvoice on transfer detail (DEV-INV-08)', async () => {
      const res = await request(server)
        .post('/api/inventory/transfers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          transferDate: '2026-02-09',
          destination: 'Gudang Selatan',
          items: [{ productId: b7ProductId, quantity: 2 }],
        })
        .expect(201);

      expect(res.body.data.details).toHaveLength(1);
      expect(res.body.data.details[0].sourcePurchaseInvoice).toBe(b7PurchaseInvoice);
    });

    // ----------------------------------------------------------------
    // DEV-INV-02: Create expense for stock loss adjustment
    // ----------------------------------------------------------------
    it('#B7-05 should create expense for stock decrease adjustment (DEV-INV-02)', async () => {
      // Get current stock
      const prodRes = await request(server)
        .get(`/api/products/${b7ProductForAdj}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      const currentStock = Number(prodRes.body.data.stockActual);

      // Count existing expenses before adjustment
      const expBefore = await request(server)
        .get('/api/finance/expenses')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      const expCountBefore = expBefore.body.meta.total;

      // Decrease stock by 10
      const newStock = currentStock - 10;
      const adjRes = await request(server)
        .post('/api/inventory/adjustments')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          adjustmentDate: '2026-02-09',
          productId: b7ProductForAdj,
          actualStock: newStock,
          reason: 'B7 loss test',
          createExpense: true,
        })
        .expect(201);

      expect(Number(adjRes.body.data.difference)).toBe(-10);

      // Verify expense was created
      const expAfter = await request(server)
        .get('/api/finance/expenses')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(expAfter.body.meta.total).toBe(expCountBefore + 1);

      // Find the new expense (most recent)
      const newExpense = expAfter.body.data[0]; // sorted by createdAt desc
      expect(newExpense.description).toContain('B7-PROD-ADJ');
      expect(Number(newExpense.amount)).toBe(80000); // 10 units x 8000 cost
      expect(newExpense.category).toBe('stock_loss');
    });

    it('#B7-06 should reject stock increase adjustment (A4 VB6 alignment)', async () => {
      // Get current stock
      const prodRes = await request(server)
        .get(`/api/products/${b7ProductForAdj}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      const currentStock = Number(prodRes.body.data.stockActual);

      // Attempt to increase stock by 5 — should be rejected
      const newStock = currentStock + 5;
      const res = await request(server)
        .post('/api/inventory/adjustments')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          adjustmentDate: '2026-02-09',
          productId: b7ProductForAdj,
          actualStock: newStock,
          reason: 'B7 gain test',
        })
        .expect(400);

      expect(res.body.message).toContain('Penyesuaian stok naik tidak didukung');
    });
  });

  // ====================================================================
  // Phase 4.6 Batch 8a — Customer Discount + Auto-Settlement
  // ====================================================================
  describe('Phase 4.6 Batch 8a — Customer Discount + Auto-Settlement', () => {
    let b8aProductId: string;
    let b8aCustomerWithDiscountId: string;
    let b8aCustomerWithArId: string;
    let b8aCustomerZeroArId: string;

    it('#B8a-01 Setup: create product + purchase + customers for batch 8a', async () => {
      // Create a dedicated product for batch 8a tests
      const prodRes = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ code: 'B8A-PROD-001', name: 'Batch8a Product', unit: 'PCS' })
        .expect(201);
      b8aProductId = prodRes.body.data.id;

      // Create purchase to stock the product (FIFO)
      await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          invoiceNumber: 'PB-B8A-001',
          purchaseDate: '2026-02-09',
          supplierId: ids.seededSupplierId,
          purchaseType: 'tunai',
          details: [{ productId: b8aProductId, purchasePrice: 5000, quantity: 200 }],
        })
        .expect(201);

      // Create customer with defaultDiscount = 5%
      const custDiscRes = await request(server)
        .post('/api/customers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'B8A-CUST-DISC',
          name: 'Customer With Default Discount',
          defaultDiscount: 5,
          creditLimit: 10000000,
          creditTermDays: 30,
        })
        .expect(201);
      b8aCustomerWithDiscountId = custDiscRes.body.data.id;

      // Create customer with outstandingAr > 0 (for AR capture test)
      const custArRes = await request(server)
        .post('/api/customers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'B8A-CUST-AR',
          name: 'Customer With AR',
          outstandingAr: 500000,
          creditLimit: 10000000,
          creditTermDays: 30,
        })
        .expect(201);
      b8aCustomerWithArId = custArRes.body.data.id;

      // Create customer with zero AR (for negative test)
      const custZeroRes = await request(server)
        .post('/api/customers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'B8A-CUST-ZERO',
          name: 'Customer Zero AR',
        })
        .expect(201);
      b8aCustomerZeroArId = custZeroRes.body.data.id;
    });

    // ----------------------------------------------------------------
    // DEV-CUST-03: Customer defaultDiscount applied in sales
    // ----------------------------------------------------------------
    it('#B8a-02 should apply customer defaultDiscount to items without explicit discount (DEV-CUST-03)', async () => {
      const res = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleDate: '2026-02-09',
          paymentType: 'tunai',
          customerId: b8aCustomerWithDiscountId,
          items: [
            { productId: b8aProductId, sellPrice: 10000, quantity: 5 },
          ],
        })
        .expect(201);

      // The item has no explicit discount, so customer's defaultDiscount (5%) should be applied
      const details = res.body.data.details;
      expect(details.length).toBeGreaterThanOrEqual(1);
      // All FIFO-allocated details should have discountPct = 5
      for (const detail of details) {
        expect(Number(detail.discountPct)).toBe(5);
      }

      // Total should be 10000 * 5 * (1 - 5/100) = 47500
      expect(Number(res.body.data.total)).toBe(47500);
    });

    it('#B8a-03 should NOT override explicit item discount with customer defaultDiscount (DEV-CUST-03)', async () => {
      const res = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleDate: '2026-02-09',
          paymentType: 'tunai',
          customerId: b8aCustomerWithDiscountId,
          items: [
            { productId: b8aProductId, sellPrice: 10000, quantity: 3, discountPct: 10 },
          ],
        })
        .expect(201);

      // The item has explicit 10% discount — should NOT be overridden by customer's 5%
      const details = res.body.data.details;
      expect(details.length).toBeGreaterThanOrEqual(1);
      for (const detail of details) {
        expect(Number(detail.discountPct)).toBe(10);
      }

      // Total should be 10000 * 3 * (1 - 10/100) = 27000
      expect(Number(res.body.data.total)).toBe(27000);
    });

    // ----------------------------------------------------------------
    // DEV-SALE-02: Capture customer AR balance at time of sale
    // ----------------------------------------------------------------
    it('#B8a-04 should NOT append AR tag to tunai sale notes (B11 VB6 alignment)', async () => {
      const res = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleDate: '2026-02-09',
          paymentType: 'tunai',
          customerId: b8aCustomerWithArId,
          notes: 'test tunai',
          items: [
            { productId: b8aProductId, sellPrice: 10000, quantity: 2 },
          ],
        })
        .expect(201);

      // B11: Tunai notes should NOT contain AR tag (VB6 doesn't append AR info)
      expect(res.body.data.notes).toBe('test tunai');
    });

    it('#B8a-05 should not capture AR info for customer with zero AR (DEV-SALE-02)', async () => {
      const res = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleDate: '2026-02-09',
          paymentType: 'tunai',
          customerId: b8aCustomerZeroArId,
          items: [
            { productId: b8aProductId, sellPrice: 10000, quantity: 1 },
          ],
        })
        .expect(201);

      // Notes should NOT contain AR info (customer has zero AR)
      const notes = res.body.data.notes;
      if (notes) {
        expect(notes).not.toContain('[AR:');
      }
    });
  });

  // ====================================================================
  // Phase 4.6 Batch 8b — Total Semantics + Purchase Validation
  // ====================================================================
  describe('Phase 4.6 Batch 8b — Total Semantics + Purchase Validation', () => {
    // Shared IDs for this batch
    let b8bProductId: string;
    let b8bProduct2Id: string;
    let b8bCustomerId: string;
    let b8bSupplierId: string;

    // ----------------------------------------------------------------
    // Setup: create dedicated product + supplier + customer for Batch 8b
    // ----------------------------------------------------------------
    beforeAll(async () => {
      // Create product 1
      const prodRes = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'B8B-PROD-001',
          name: 'Batch 8b Test Product 1',
          unit: 'PCS',
          purchasePrice: 5000,
        })
        .expect(201);
      b8bProductId = prodRes.body.data.id;

      // Create product 2
      const prod2Res = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'B8B-PROD-002',
          name: 'Batch 8b Test Product 2',
          unit: 'PCS',
          purchasePrice: 8000,
        })
        .expect(201);
      b8bProduct2Id = prod2Res.body.data.id;

      // Create supplier
      const supRes = await request(server)
        .post('/api/suppliers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'B8B-SUP',
          name: 'Batch 8b Test Supplier',
        })
        .expect(201);
      b8bSupplierId = supRes.body.data.id;

      // Create customer
      const custRes = await request(server)
        .post('/api/customers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'B8B-CUST',
          name: 'Batch 8b Test Customer',
          isActive: true,
          creditLimit: 10000000,
        })
        .expect(201);
      b8bCustomerId = custRes.body.data.id;

      // Purchase stock for both products
      await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          invoiceNumber: 'PB-B8B-001',
          purchaseDate: '2026-02-09',
          supplierId: b8bSupplierId,
          purchaseType: 'tunai',
          details: [
            { productId: b8bProductId, purchasePrice: 5000, quantity: 100 },
            { productId: b8bProduct2Id, purchasePrice: 8000, quantity: 100 },
          ],
        })
        .expect(201);
    });

    // ----------------------------------------------------------------
    // DEV-SALE-10: Audit total field semantics (gross vs net)
    // ----------------------------------------------------------------
    it('#B8b-01 should calculate totalAmount as net after item discounts and tax (DEV-SALE-10)', async () => {
      // qty=2, price=10000, discount=10%, tax=11%
      // Expected net: 2 * 10000 * (1 - 0.10) * (1 + 0.11) = 2 * 10000 * 0.9 * 1.11 = 19980
      const res = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleDate: '2026-02-09',
          paymentType: 'tunai',
          customerId: b8bCustomerId,
          items: [
            {
              productId: b8bProductId,
              sellPrice: 10000,
              quantity: 2,
              discountPct: 10,
              taxPct: 11,
            },
          ],
        })
        .expect(201);

      // total should be net amount = 19980
      expect(Number(res.body.data.total)).toBeCloseTo(19980, 0);
      // subtotal should equal total since there's no header-level discount/tax
      expect(Number(res.body.data.subtotal)).toBeCloseTo(19980, 0);
    });

    it('#B8b-02 should correctly store totalAmount for multi-item sale with mixed discounts (DEV-SALE-10)', async () => {
      // Item 1: qty=3, price=10000, discount=5%, tax=0%
      //   net1 = 3 * 10000 * 0.95 = 28500
      // Item 2: qty=1, price=20000, discount=15%, tax=11%
      //   net2 = 1 * 20000 * 0.85 * 1.11 = 18870
      // Expected total = 28500 + 18870 = 47370
      const res = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleDate: '2026-02-09',
          paymentType: 'tunai',
          customerId: b8bCustomerId,
          items: [
            {
              productId: b8bProductId,
              sellPrice: 10000,
              quantity: 3,
              discountPct: 5,
              taxPct: 0,
            },
            {
              productId: b8bProduct2Id,
              sellPrice: 20000,
              quantity: 1,
              discountPct: 15,
              taxPct: 11,
            },
          ],
        })
        .expect(201);

      // total = 28500 + 18870 = 47370
      expect(Number(res.body.data.total)).toBeCloseTo(47370, 0);
      expect(Number(res.body.data.subtotal)).toBeCloseTo(47370, 0);
    });

    // ----------------------------------------------------------------
    // DEV-PUR-09: isValidated workflow on PurchaseDetail
    // ----------------------------------------------------------------
    it('#B8b-03 should create purchase details with isValidated=false by default (DEV-PUR-09)', async () => {
      const res = await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          invoiceNumber: 'PB-B8B-VAL-001',
          purchaseDate: '2026-02-09',
          supplierId: b8bSupplierId,
          purchaseType: 'tunai',
          details: [
            { productId: b8bProductId, purchasePrice: 5000, quantity: 10 },
            { productId: b8bProduct2Id, purchasePrice: 8000, quantity: 5 },
          ],
        })
        .expect(201);

      // Both details should have isValidated=false
      expect(res.body.data.details).toHaveLength(2);
      for (const detail of res.body.data.details) {
        expect(detail.isValidated).toBe(false);
      }
    });

    it('#B8b-04 should validate purchase detail (DEV-PUR-09)', async () => {
      // Create a purchase to validate
      const createRes = await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          invoiceNumber: 'PB-B8B-VAL-002',
          purchaseDate: '2026-02-09',
          supplierId: b8bSupplierId,
          purchaseType: 'tunai',
          details: [
            { productId: b8bProductId, purchasePrice: 5000, quantity: 20 },
          ],
        })
        .expect(201);

      const purchaseId = createRes.body.data.id;
      const detailId = createRes.body.data.details[0].id;

      // Validate the detail
      const valRes = await request(server)
        .patch(`/api/purchases/${purchaseId}/details/${detailId}/validate`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(valRes.body.data.isValidated).toBe(true);

      // Verify via findOne
      const getRes = await request(server)
        .get(`/api/purchases/${purchaseId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      const validatedDetail = getRes.body.data.details.find(
        (d: any) => d.id === detailId,
      );
      expect(validatedDetail.isValidated).toBe(true);
    });
  });

  // ====================================================================
  // Phase 4.6 Batch 8c — Giro Architecture (DEV-PAY-19)
  // ====================================================================
  describe('Phase 4.6 Batch 8c — Giro Architecture', () => {
    let b8cProductId: string;
    let b8cCustomerId: string;
    let b8cSupplierId: string;
    let b8cSaleId: string;
    let b8cPurchaseId: string;

    it('#B8c-00 Setup: create product, customer, supplier, kredit sale + purchase for giro tests', async () => {
      // Create product
      const prodRes = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ code: 'B8C-PROD-001', name: 'Batch8c Product', unit: 'PCS' })
        .expect(201);
      b8cProductId = prodRes.body.data.id;

      // Create supplier
      const supRes = await request(server)
        .post('/api/suppliers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ code: 'B8C-SUP-001', name: 'Batch8c Supplier' })
        .expect(201);
      b8cSupplierId = supRes.body.data.id;

      // Purchase to stock the product — kredit purchase creates AP
      const purchRes = await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          invoiceNumber: 'PB-B8C-001',
          purchaseDate: '2026-02-09',
          supplierId: b8cSupplierId,
          purchaseType: 'kredit',
          dueDate: '2026-03-09',
          details: [{ productId: b8cProductId, purchasePrice: 5000, quantity: 100 }],
        })
        .expect(201);
      b8cPurchaseId = purchRes.body.data.id;

      // Create customer with credit limit
      const custRes = await request(server)
        .post('/api/customers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'B8C-CUST-001',
          name: 'Batch8c Customer',
          creditLimit: 10000000,
          creditTermDays: 30,
        })
        .expect(201);
      b8cCustomerId = custRes.body.data.id;

      // Kredit sale to create AR for customer
      const saleRes = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleDate: '2026-02-09',
          paymentType: 'kredit',
          customerId: b8cCustomerId,
          dueDate: '2026-03-09',
          items: [{ productId: b8cProductId, sellPrice: 10000, quantity: 10 }],
        })
        .expect(201);
      b8cSaleId = saleRes.body.data.id;

      // Verify customer has AR and supplier has AP
      const custCheck = await request(server)
        .get(`/api/customers/${b8cCustomerId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(Number(custCheck.body.outstandingAr)).toBeGreaterThan(0);

      const supCheck = await request(server)
        .get(`/api/suppliers/${b8cSupplierId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(Number(supCheck.body.outstandingAp)).toBeGreaterThan(0);
    });

    // ----------------------------------------------------------------
    // DEV-PAY-19: Receivable giro clearing does NOT create payment record
    // ----------------------------------------------------------------
    it('#B8c-01 should NOT create a ReceivablePayment record when receivable giro is cleared (DEV-PAY-19)', async () => {
      // Get customer AR before
      const custBefore = await request(server)
        .get(`/api/customers/${b8cCustomerId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      const arBefore = Number(custBefore.body.outstandingAr);

      // Count existing ReceivablePayment records for this customer
      const paymentsBefore = await request(server)
        .get(`/api/payments/receivables?customerId=${b8cCustomerId}&limit=200`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      const paymentCountBefore = paymentsBefore.body.meta.total;

      // Count existing kas masuk entries
      const cashBefore = await request(server)
        .get('/api/finance/cash?direction=masuk')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      const cashCountBefore = cashBefore.body.meta.total;

      // Create receivable giro for 25000
      const giroRes = await request(server)
        .post('/api/payments/giros/receivables')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          giroNumber: 'GR-B8C-RCV-001',
          customerId: b8cCustomerId,
          amount: 25000,
          dueDate: '2026-04-01',
          saleHeaderId: b8cSaleId,
        })
        .expect(201);

      // Clear the giro
      const clearRes = await request(server)
        .patch(`/api/payments/giros/receivables/${giroRes.body.data.id}/clear`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(clearRes.body.data.status).toBe('cair');

      // VERIFY 1: Customer AR should decrease by giro amount
      const custAfter = await request(server)
        .get(`/api/customers/${b8cCustomerId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(Number(custAfter.body.outstandingAr)).toBe(arBefore - 25000);

      // VERIFY 2: NO ReceivablePayment record was created
      // VB6: Giro is a separate payment instrument — clearing a giro does NOT create
      // a ReceivablePayment record. Only manual AR payments (FrmPiutang) create those.
      const paymentsAfter = await request(server)
        .get(`/api/payments/receivables?customerId=${b8cCustomerId}&limit=200`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(paymentsAfter.body.meta.total).toBe(paymentCountBefore);

      // VERIFY 3: NO kas masuk entry was created (VB6: giro clear does not create kas)
      const cashAfter = await request(server)
        .get('/api/finance/cash?direction=masuk')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(cashAfter.body.meta.total).toBe(cashCountBefore);
    });

    // ----------------------------------------------------------------
    // DEV-PAY-19: Payable giro clearing does NOT create payment record
    // ----------------------------------------------------------------
    it('#B8c-02 should NOT create a PayablePayment record when payable giro is cleared (DEV-PAY-19)', async () => {
      // Get supplier AP before
      const supBefore = await request(server)
        .get(`/api/suppliers/${b8cSupplierId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      const apBefore = Number(supBefore.body.outstandingAp);

      // Count existing PayablePayment records for this supplier
      const paymentsBefore = await request(server)
        .get(`/api/payments/payables?supplierId=${b8cSupplierId}&limit=200`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      const paymentCountBefore = paymentsBefore.body.meta.total;

      // Count existing kas keluar entries
      const cashBefore = await request(server)
        .get('/api/finance/cash?direction=keluar')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      const cashCountBefore = cashBefore.body.meta.total;

      // Create payable giro for 50000
      const giroRes = await request(server)
        .post('/api/payments/giros/payables')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          giroNumber: 'GR-B8C-PAY-001',
          supplierId: b8cSupplierId,
          amount: 50000,
          dueDate: '2026-04-01',
          purchaseHeaderId: b8cPurchaseId,
        })
        .expect(201);

      // Clear the giro
      const clearRes = await request(server)
        .patch(`/api/payments/giros/payables/${giroRes.body.data.id}/clear`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(clearRes.body.data.status).toBe('cair');

      // VERIFY 1: Supplier AP should decrease by giro amount
      const supAfter = await request(server)
        .get(`/api/suppliers/${b8cSupplierId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(Number(supAfter.body.outstandingAp)).toBe(apBefore - 50000);

      // VERIFY 2: NO PayablePayment record was created
      // VB6: Giro is a separate payment instrument — clearing a giro does NOT create
      // a PayablePayment record. Only manual AP payments (FrmHutang) create those.
      const paymentsAfter = await request(server)
        .get(`/api/payments/payables?supplierId=${b8cSupplierId}&limit=200`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(paymentsAfter.body.meta.total).toBe(paymentCountBefore);

      // VERIFY 3: NO kas keluar entry was created (VB6: giro clear does not create kas)
      const cashAfter = await request(server)
        .get('/api/finance/cash?direction=keluar')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
      expect(cashAfter.body.meta.total).toBe(cashCountBefore);
    });
  });
});
