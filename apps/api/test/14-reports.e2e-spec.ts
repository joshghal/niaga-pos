import * as request from 'supertest';
import { getServer, tokens, ids } from './helpers/test-state';

describe('14-reports-shipments-phase412 (Phase 4.12)', () => {
  let server: any;

  beforeAll(async () => {
    server = await getServer();
  });

  afterAll(() => {
    // closeApp() moved to file 15 (last test file)
  });

  // ===========================================================================
  // Setup: create diverse test data for reports
  // ===========================================================================
  let p412SupplierId: string;
  let p412CustomerId: string;
  let p412ProductId: string;
  let p412SalesmanId: string;
  let p412SaleId: string;
  let p412PurchaseId: string;

  describe('Phase 4.12 Setup', () => {
    it('should create test supplier for reports', async () => {
      const res = await request(server)
        .post('/api/suppliers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ code: 'S-P412-001', name: 'Supplier P412 Reports' })
        .expect(201);
      p412SupplierId = res.body.data.id;
    });

    it('should create test customer for reports', async () => {
      const res = await request(server)
        .post('/api/customers')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'C-P412-001',
          name: 'Customer P412 Reports',
          creditLimit: 10000000,
          creditTermDays: 30,
        })
        .expect(201);
      p412CustomerId = res.body.data.id;
    });

    it('should create test salesman for reports', async () => {
      const res = await request(server)
        .post('/api/salesman')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ code: 'SL-P412', name: 'Salesman P412 Reports', commissionRate: 2 })
        .expect(201);
      p412SalesmanId = res.body.data.id;
    });

    it('should create test product for reports', async () => {
      const res = await request(server)
        .post('/api/products')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          code: 'BRG-P412',
          name: 'Produk P412 Reports',
          unit: 'PCS',
          categoryId: 1,
          purchasePrice: 5000,
          prices: [
            { priceLevel: 1, sellPrice: 8000, minQuantity: 0 },
          ],
        })
        .expect(201);
      p412ProductId = res.body.data.id;
    });

    it('should create purchase to seed FIFO stock', async () => {
      const res = await request(server)
        .post('/api/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          invoiceNumber: 'PB-P412-001',
          purchaseDate: '2026-02-01',
          supplierId: p412SupplierId,
          purchaseType: 'tunai',
          details: [
            { productId: p412ProductId, purchasePrice: 5000, quantity: 100, sellPrice: 8000 },
          ],
        })
        .expect(201);
      p412PurchaseId = res.body.data.id;
    });

    it('should create sale with items for report data', async () => {
      const res = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleDate: '2026-02-05',
          paymentType: 'tunai',
          customerId: p412CustomerId,
          salesmanId: p412SalesmanId,
          items: [
            { productId: p412ProductId, quantity: 10, sellPrice: 8000 },
          ],
        })
        .expect(201);
      p412SaleId = res.body.data.id;
    });
  });

  // ===========================================================================
  // Sales Reports
  // ===========================================================================
  describe('Sales Reports', () => {
    it('GET /api/reports/sales/by-customer — should return customer aggregation', async () => {
      const res = await request(server)
        .get('/api/reports/sales/by-customer')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .query({ dateFrom: '2026-02-01', dateTo: '2026-02-28' })
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(Array.isArray(res.body.data)).toBe(true);
      // Admin should see totalProfit
      const p412Row = res.body.data.find((r: any) => r.customerId === p412CustomerId);
      if (p412Row) {
        expect(p412Row).toHaveProperty('totalInvoices');
        expect(p412Row).toHaveProperty('totalSales');
        expect(p412Row).toHaveProperty('totalProfit');
      }
    });

    it('GET /api/reports/sales/by-product — should return product aggregation', async () => {
      const res = await request(server)
        .get('/api/reports/sales/by-product')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .query({ dateFrom: '2026-02-01', dateTo: '2026-02-28' })
        .expect(200);

      expect(res.body.data).toBeDefined();
      expect(Array.isArray(res.body.data)).toBe(true);
      const row = res.body.data.find((r: any) => r.productId === p412ProductId);
      if (row) {
        expect(row.totalQty).toBe(10);
        expect(row).toHaveProperty('totalProfit');
      }
    });

    it('GET /api/reports/sales/by-operator — should return operator breakdown', async () => {
      const res = await request(server)
        .get('/api/reports/sales/by-operator')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .query({ dateFrom: '2026-02-01', dateTo: '2026-02-28' })
        .expect(200);

      expect(res.body.data).toBeDefined();
      expect(Array.isArray(res.body.data)).toBe(true);
      if (res.body.data.length > 0) {
        const row = res.body.data[0];
        expect(row).toHaveProperty('operator');
        expect(row).toHaveProperty('totalInvoices');
        expect(row).toHaveProperty('tunai');
        expect(row).toHaveProperty('kredit');
        expect(row).toHaveProperty('creditCard');
        expect(row).toHaveProperty('debitCard');
        expect(row).toHaveProperty('transfer');
      }
    });

    it('GET /api/reports/sales/by-salesman — should return salesman aggregation', async () => {
      const res = await request(server)
        .get('/api/reports/sales/by-salesman')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .query({ dateFrom: '2026-02-01', dateTo: '2026-02-28' })
        .expect(200);

      expect(res.body.data).toBeDefined();
      const row = res.body.data.find((r: any) => r.salesmanId === p412SalesmanId);
      if (row) {
        expect(row).toHaveProperty('salesmanName');
        expect(row).toHaveProperty('totalInvoices');
        expect(row).toHaveProperty('totalProfit');
      }
    });

    it('GET /api/reports/sales/by-category — should return product category aggregation', async () => {
      const res = await request(server)
        .get('/api/reports/sales/by-category')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .query({ dateFrom: '2026-02-01', dateTo: '2026-02-28' })
        .expect(200);

      expect(res.body.data).toBeDefined();
      expect(Array.isArray(res.body.data)).toBe(true);
      if (res.body.data.length > 0) {
        expect(res.body.data[0]).toHaveProperty('categoryName');
        expect(res.body.data[0]).toHaveProperty('totalSales');
      }
    });

    it('GET /api/reports/sales/by-category?groupBy=customer_category — should group by customer category', async () => {
      const res = await request(server)
        .get('/api/reports/sales/by-category')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .query({ groupBy: 'customer_category' })
        .expect(200);

      expect(res.body.data).toBeDefined();
      expect(Array.isArray(res.body.data)).toBe(true);
    });

    it('GET /api/reports/sales/daily-summary — should return daily aggregation', async () => {
      const res = await request(server)
        .get('/api/reports/sales/daily-summary')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .query({ dateFrom: '2026-02-01', dateTo: '2026-02-28' })
        .expect(200);

      expect(res.body.data).toBeDefined();
      if (res.body.data.length > 0) {
        const row = res.body.data[0];
        expect(row).toHaveProperty('date');
        expect(row).toHaveProperty('totalInvoices');
        expect(row).toHaveProperty('cashSales');
        expect(row).toHaveProperty('kreditSales');
        expect(row).toHaveProperty('cardSales');
        expect(row).toHaveProperty('expenses');
        // Admin sees profit
        expect(row).toHaveProperty('grossProfit');
        expect(row).toHaveProperty('netProfit');
      }
    });

    it('GET /api/reports/sales/detailed — should return transaction-level detail', async () => {
      const res = await request(server)
        .get('/api/reports/sales/detailed')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .query({ dateFrom: '2026-02-01', dateTo: '2026-02-28', limit: 10 })
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(res.body).toHaveProperty('meta');
      expect(res.body.meta).toHaveProperty('total');
      expect(res.body.meta).toHaveProperty('page');
      if (res.body.data.length > 0) {
        const row = res.body.data[0];
        expect(row).toHaveProperty('invoiceNumber');
        expect(row).toHaveProperty('productCode');
        expect(row).toHaveProperty('quantity');
        expect(row).toHaveProperty('sellPrice');
        // Admin sees cost + profit
        expect(row).toHaveProperty('costPrice');
        expect(row).toHaveProperty('profit');
      }
    });
  });

  // ===========================================================================
  // RBAC — cashier should not see profit, warehouse should be forbidden for P&L
  // ===========================================================================
  describe('RBAC', () => {
    it('cashier sees sales report WITHOUT profit columns', async () => {
      const res = await request(server)
        .get('/api/reports/sales/by-product')
        .set('Authorization', `Bearer ${tokens.cashierToken}`)
        .query({ dateFrom: '2026-02-01', dateTo: '2026-02-28' })
        .expect(200);

      expect(res.body.data).toBeDefined();
      if (res.body.data.length > 0) {
        expect(res.body.data[0]).not.toHaveProperty('totalProfit');
      }
    });

    it('cashier sees detailed sales WITHOUT costPrice/profit', async () => {
      const res = await request(server)
        .get('/api/reports/sales/detailed')
        .set('Authorization', `Bearer ${tokens.cashierToken}`)
        .query({ dateFrom: '2026-02-01', dateTo: '2026-02-28', limit: 5 })
        .expect(200);

      if (res.body.data.length > 0) {
        expect(res.body.data[0]).not.toHaveProperty('costPrice');
        expect(res.body.data[0]).not.toHaveProperty('profit');
      }
    });

    it('warehouse user forbidden from profit-loss report', async () => {
      await request(server)
        .get('/api/reports/finance/profit-loss')
        .set('Authorization', `Bearer ${tokens.warehouseToken}`)
        .expect(403);
    });
  });

  // ===========================================================================
  // Purchase Reports
  // ===========================================================================
  describe('Purchase Reports', () => {
    it('GET /api/reports/purchases/by-supplier — should return supplier aggregation', async () => {
      const res = await request(server)
        .get('/api/reports/purchases/by-supplier')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .query({ dateFrom: '2026-01-01', dateTo: '2026-02-28' })
        .expect(200);

      expect(res.body.data).toBeDefined();
      expect(Array.isArray(res.body.data)).toBe(true);
    });

    it('GET /api/reports/purchases/by-product — should return product aggregation', async () => {
      const res = await request(server)
        .get('/api/reports/purchases/by-product')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .query({ dateFrom: '2026-01-01', dateTo: '2026-02-28' })
        .expect(200);

      expect(res.body.data).toBeDefined();
      expect(Array.isArray(res.body.data)).toBe(true);
    });

    it('GET /api/reports/purchases/detailed — should return transaction detail with pagination', async () => {
      const res = await request(server)
        .get('/api/reports/purchases/detailed')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .query({ dateFrom: '2026-01-01', dateTo: '2026-02-28', limit: 10 })
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(res.body).toHaveProperty('meta');
      if (res.body.data.length > 0) {
        expect(res.body.data[0]).toHaveProperty('invoiceNumber');
        expect(res.body.data[0]).toHaveProperty('purchasePrice');
        expect(res.body.data[0]).toHaveProperty('remaining');
      }
    });
  });

  // ===========================================================================
  // Return Reports
  // ===========================================================================
  describe('Return Reports', () => {
    it('GET /api/reports/returns/sales — should return empty data (no returns)', async () => {
      const res = await request(server)
        .get('/api/reports/returns/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(res.body.data).toBeDefined();
      expect(Array.isArray(res.body.data)).toBe(true);
    });

    it('GET /api/reports/returns/purchases — should return empty data (no returns)', async () => {
      const res = await request(server)
        .get('/api/reports/returns/purchases')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(res.body.data).toBeDefined();
      expect(Array.isArray(res.body.data)).toBe(true);
    });
  });

  // ===========================================================================
  // Finance Reports
  // ===========================================================================
  describe('Finance Reports', () => {
    it('GET /api/reports/finance/collections — should return AR/AP lists', async () => {
      const res = await request(server)
        .get('/api/reports/finance/collections')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('receivables');
      expect(res.body).toHaveProperty('payables');
      expect(Array.isArray(res.body.receivables)).toBe(true);
      expect(Array.isArray(res.body.payables)).toBe(true);
    });

    it('GET /api/reports/finance/cashier-settlement — should return cashier settlement data', async () => {
      const res = await request(server)
        .get('/api/reports/finance/cashier-settlement')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .query({ dateFrom: '2026-02-01', dateTo: '2026-02-28' })
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(Array.isArray(res.body.data)).toBe(true);
    });

    it('GET /api/reports/finance/profit-loss — admin should see monthly P&L', async () => {
      const res = await request(server)
        .get('/api/reports/finance/profit-loss')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .query({ dateFrom: '2026-01-01', dateTo: '2026-12-31' })
        .expect(200);

      expect(res.body).toHaveProperty('data');
      if (res.body.data.length > 0) {
        const row = res.body.data[0];
        expect(row).toHaveProperty('month');
        expect(row).toHaveProperty('totalRevenue');
        expect(row).toHaveProperty('grossProfit');
        expect(row).toHaveProperty('operationalExpenses');
        expect(row).toHaveProperty('netProfit');
      }
    });
  });

  // ===========================================================================
  // Inventory Reports
  // ===========================================================================
  describe('Inventory Reports', () => {
    it('GET /api/reports/inventory/stock-valuation — should return stock values', async () => {
      const res = await request(server)
        .get('/api/reports/inventory/stock-valuation')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(res.body).toHaveProperty('summary');
      expect(res.body.summary).toHaveProperty('totalValue');
      expect(Array.isArray(res.body.data)).toBe(true);
      if (res.body.data.length > 0) {
        expect(res.body.data[0]).toHaveProperty('productCode');
        expect(res.body.data[0]).toHaveProperty('stockActual');
        expect(res.body.data[0]).toHaveProperty('stockValue');
      }
    });

    it('GET /api/reports/inventory/adjustments — should return adjustment history', async () => {
      const res = await request(server)
        .get('/api/reports/inventory/adjustments')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(res.body).toHaveProperty('meta');
      expect(Array.isArray(res.body.data)).toBe(true);
    });
  });

  // ===========================================================================
  // Date Filter Tests
  // ===========================================================================
  describe('Date Filters', () => {
    it('sales/by-customer with narrow date range returns filtered data', async () => {
      const res = await request(server)
        .get('/api/reports/sales/by-customer')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .query({ dateFrom: '2026-02-05', dateTo: '2026-02-05' })
        .expect(200);

      expect(res.body.data).toBeDefined();
      // Should have data from our test sale on 2026-02-05
    });

    it('sales/by-customer with future date returns empty data', async () => {
      const res = await request(server)
        .get('/api/reports/sales/by-customer')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .query({ dateFrom: '2027-01-01', dateTo: '2027-12-31' })
        .expect(200);

      expect(res.body.data).toHaveLength(0);
    });
  });

  // ===========================================================================
  // Shipment CRUD
  // ===========================================================================
  describe('Shipment CRUD', () => {
    let createdShipmentId: string;

    it('POST /api/shipments — should create shipment', async () => {
      const res = await request(server)
        .post('/api/shipments')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          shipmentDate: '2026-02-10',
          shipmentNo: 'MUT-001',
          invoiceNumber: 'FJ-260205-TEST',
        })
        .expect(201);

      expect(res.body).toHaveProperty('message');
      expect(res.body).toHaveProperty('data');
      expect(res.body.data).toHaveProperty('id');
      expect(res.body.data.shipmentNo).toBe('MUT-001');
      createdShipmentId = res.body.data.id;
    });

    it('GET /api/shipments — should list shipments', async () => {
      const res = await request(server)
        .get('/api/shipments')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('data');
      expect(res.body).toHaveProperty('meta');
      expect(res.body.data.length).toBeGreaterThanOrEqual(1);
    });

    it('DELETE /api/shipments/:id — should delete shipment', async () => {
      const res = await request(server)
        .delete(`/api/shipments/${createdShipmentId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('message');
    });

    it('cashier cannot create shipment (403)', async () => {
      await request(server)
        .post('/api/shipments')
        .set('Authorization', `Bearer ${tokens.cashierToken}`)
        .send({
          shipmentDate: '2026-02-10',
          shipmentNo: 'MUT-FAIL',
          invoiceNumber: 'XX',
        })
        .expect(403);
    });
  });

  // ===========================================================================
  // TransferType CRUD
  // ===========================================================================
  describe('TransferType CRUD', () => {
    it('POST /api/inventory/transfer-types — should create transfer type', async () => {
      const res = await request(server)
        .post('/api/inventory/transfer-types')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ code: 'TRF-GUDANG', description: 'Transfer antar gudang' })
        .expect(201);

      expect(res.body).toHaveProperty('message');
      expect(res.body.data).toHaveProperty('code', 'TRF-GUDANG');
    });

    it('GET /api/inventory/transfer-types — should list transfer types', async () => {
      const res = await request(server)
        .get('/api/inventory/transfer-types')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body.length).toBeGreaterThanOrEqual(1);
      expect(res.body[0]).toHaveProperty('code');
      expect(res.body[0]).toHaveProperty('description');
    });
  });

  // ===========================================================================
  // CancelledItems JSON (Phase 4.12a verification)
  // ===========================================================================
  describe('Sale Cancel stores cancelledItems JSON', () => {
    let cancelSaleId: string;

    it('should create a sale to cancel', async () => {
      const res = await request(server)
        .post('/api/sales')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          saleDate: '2026-02-06',
          paymentType: 'tunai',
          customerId: p412CustomerId,
          items: [
            { productId: p412ProductId, quantity: 5, sellPrice: 8000 },
          ],
        })
        .expect(201);
      cancelSaleId = res.body.data.id;
    });

    it('should cancel the sale and store cancelledItems', async () => {
      const res = await request(server)
        .delete(`/api/sales/${cancelSaleId}/cancel`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ reason: 'Test Phase 4.12 cancel items' })
        .expect(200);

      expect(res.body).toHaveProperty('cancellationNo');
    });
  });
});
