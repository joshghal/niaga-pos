import { http, HttpResponse } from 'msw';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

export const handlers = [
  // Default handler for giro due-today (StatusBar fetches on mount)
  http.get(`${API_URL}/api/payments/giros/due-today`, () => {
    return HttpResponse.json({ data: [], count: 0 });
  }),
  // Default handler for company settings (PosSaveButton fetches on mount)
  http.get(`${API_URL}/api/settings/company`, () => {
    return HttpResponse.json({
      message: 'Informasi perusahaan berhasil diambil',
      data: { company_name: 'POS GROSIR 6.0', company_address: '' },
    });
  }),
];
