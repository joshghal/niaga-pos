import { http, HttpResponse } from 'msw';
import { server } from '@/test/msw/server';
import { purchasesService, CreatePurchaseDto } from '../purchases.service';

const API_URL = 'http://localhost:3001';

describe('Purchases Service', () => {
  describe('DEV-PUR-01: createPurchase response unwrapping', () => {
    it('should unwrap data from API response wrapper', async () => {
      // Backend returns { message: "Pembelian berhasil ditambahkan", data: { id, invoiceNumber } }
      server.use(
        http.post(`${API_URL}/api/purchases`, () => {
          return HttpResponse.json({
            message: 'Pembelian berhasil ditambahkan',
            data: {
              id: 'pur-123',
              invoiceNumber: 'PUR-001',
            },
          }, { status: 201 });
        })
      );

      const dto: CreatePurchaseDto = {
        supplierId: 'sup-1',
        purchaseType: 'tunai',
        taxRate: 11,
        purchaseDate: '2026-02-10',
        details: [
          {
            productId: 'p1',
            quantity: 10,
            purchasePrice: 85000,
          },
        ],
      };

      const result = await purchasesService.createPurchase(dto, 'test-token');

      // After fix, should return the inner data object { id, invoiceNumber }
      expect(result.id).toBe('pur-123');
      expect(result.invoiceNumber).toBe('PUR-001');
    });
  });
});
