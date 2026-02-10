import { http, HttpResponse } from 'msw';
import { server } from '@/test/msw/server';
import { salesService } from '../sales.service';

const API_URL = 'http://localhost:3001';

describe('SalesService', () => {
  it('createSale() sends POST /api/sales with correct payload', async () => {
    let receivedBody: any;
    server.use(
      http.post(`${API_URL}/api/sales`, async ({ request }) => {
        receivedBody = await request.json();
        return HttpResponse.json({
          message: 'Success',
          data: { id: 's1', invoiceNumber: 'INV-001' },
        }, { status: 201 });
      })
    );

    await salesService.createSale({
      customerId: 'c1',
      salesmanId: 'sl1',
      paymentType: 'tunai',
      items: [{ productId: 'p1', quantity: 2, sellPrice: 95000 }],
    }, 'token');
    expect(receivedBody.customerId).toBe('c1');
    expect(receivedBody.items).toHaveLength(1);
  });

  it('createSale() returns sale header with invoiceNumber', async () => {
    server.use(
      http.post(`${API_URL}/api/sales`, () => {
        return HttpResponse.json({
          message: 'Success',
          data: { id: 's1', invoiceNumber: 'INV-001' },
        }, { status: 201 });
      })
    );

    const result = await salesService.createSale({ customerId: 'c1', items: [] }, 'token');
    expect(result.data.invoiceNumber).toBe('INV-001');
  });

  it('cancelSale() sends DELETE /api/sales/:id/cancel', async () => {
    let called = false;
    server.use(
      http.delete(`${API_URL}/api/sales/s1/cancel`, () => {
        called = true;
        return HttpResponse.json({ message: 'Cancelled' });
      })
    );

    await salesService.cancelSale('s1', 'Salah input', 'token');
    expect(called).toBe(true);
  });

  describe('DEV-SALE-01: cancelSale should pass reason in request body', () => {
    it('should send reason in DELETE request body', async () => {
      let capturedBody: any = null;

      server.use(
        http.delete(`${API_URL}/api/sales/:id/cancel`, async ({ request }) => {
          capturedBody = await request.json();
          return HttpResponse.json({
            message: 'Penjualan berhasil dibatalkan',
          });
        })
      );

      await salesService.cancelSale('sale-123', 'Stock incorrect', 'test-token');

      // After fix, the reason should be sent in the request body
      expect(capturedBody).not.toBeNull();
      expect(capturedBody.reason).toBe('Stock incorrect');
    });
  });
});
