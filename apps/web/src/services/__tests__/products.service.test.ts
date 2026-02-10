import { http, HttpResponse } from 'msw';
import { server } from '@/test/msw/server';
import { productsService } from '../products.service';

const API_URL = 'http://localhost:3001';

describe('ProductsService', () => {
  it('getProducts() sends GET /api/products with pagination params', async () => {
    let requestUrl = '';
    server.use(
      http.get(`${API_URL}/api/products`, ({ request }) => {
        requestUrl = request.url;
        return HttpResponse.json({ data: [], meta: { total: 0, page: 1, limit: 20, totalPages: 0 } });
      })
    );

    await productsService.getProducts({ page: 1, limit: 20 });
    expect(requestUrl).toContain('page=1');
    expect(requestUrl).toContain('limit=20');
  });

  it('lookupProduct() sends GET /api/products/lookup?barcode=X', async () => {
    server.use(
      http.get(`${API_URL}/api/products/lookup`, ({ request }) => {
        const url = new URL(request.url);
        const barcode = url.searchParams.get('barcode');
        if (barcode === '8990001234567') {
          return HttpResponse.json({
            message: 'Barang ditemukan',
            data: {
              id: 'p1', code: 'BRG001', barcode: '8990001234567', name: 'Indomie', unit: 'DUS',
              sellPrice1: '95000', stockActual: 100,
            },
          });
        }
        return HttpResponse.json({ statusCode: 404, message: 'Not found' }, { status: 404 });
      })
    );

    const result = await productsService.lookupProduct('8990001234567');
    expect(result.code).toBe('BRG001');
  });

  it('lookupProduct() throws 404 on no match', async () => {
    server.use(
      http.get(`${API_URL}/api/products/lookup`, () => {
        return HttpResponse.json({ statusCode: 404, message: 'Not found' }, { status: 404 });
      })
    );

    await expect(productsService.lookupProduct('0000000')).rejects.toMatchObject({ statusCode: 404 });
  });

  describe('DEV-PROD-01: lookupProduct response unwrapping', () => {
    it('should unwrap data from API response wrapper', async () => {
      // Backend returns { message: "Barang ditemukan", data: product }
      server.use(
        http.get(`${API_URL}/api/products/lookup`, () => {
          return HttpResponse.json({
            message: 'Barang ditemukan',
            data: {
              id: 'p1',
              code: 'BRG001',
              barcode: '8990001234567',
              name: 'Indomie Goreng',
              unit: 'DUS',
              costPrice: '85000',
              sellPrice1: '95000',
              stockActual: 100,
            },
          });
        })
      );

      const result = await productsService.lookupProduct('8990001234567');

      // After fix, should return the inner product object directly
      expect(result.id).toBe('p1');
      expect(result.code).toBe('BRG001');
      expect(result.name).toBe('Indomie Goreng');
      expect(result.barcode).toBe('8990001234567');
    });
  });
});
