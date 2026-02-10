import { http, HttpResponse } from 'msw';
import { server } from '@/test/msw/server';
import { apiClient } from '../api-client';

const API_URL = 'http://localhost:3001';

describe('ApiClient', () => {
  it('prefixes requests with NEXT_PUBLIC_API_URL/api', async () => {
    let requestUrl = '';
    server.use(
      http.get(`${API_URL}/api/test`, ({ request }) => {
        requestUrl = request.url;
        return HttpResponse.json({ data: 'ok' });
      })
    );

    await apiClient.get('/test');
    expect(requestUrl).toBe(`${API_URL}/api/test`);
  });

  it('attaches Authorization Bearer header when token exists', async () => {
    let authHeader = '';
    server.use(
      http.get(`${API_URL}/api/test`, ({ request }) => {
        authHeader = request.headers.get('Authorization') || '';
        return HttpResponse.json({ data: 'ok' });
      })
    );

    await apiClient.get('/test', { token: 'my-token' });
    expect(authHeader).toBe('Bearer my-token');
  });

  it('does not attach Authorization header when no token', async () => {
    let authHeader: string | null = 'initial';
    server.use(
      http.get(`${API_URL}/api/test`, ({ request }) => {
        authHeader = request.headers.get('Authorization');
        return HttpResponse.json({ data: 'ok' });
      })
    );

    await apiClient.get('/test');
    expect(authHeader).toBeNull();
  });

  it('correctly handles GET responses', async () => {
    server.use(
      http.get(`${API_URL}/api/items`, () => {
        return HttpResponse.json({ data: [{ id: 1 }], meta: { total: 1 } });
      })
    );

    const result = await apiClient.get<{ data: { id: number }[]; meta: { total: number } }>('/items');
    expect(result.data).toEqual([{ id: 1 }]);
  });

  it('correctly handles POST requests', async () => {
    let receivedBody: any;
    server.use(
      http.post(`${API_URL}/api/items`, async ({ request }) => {
        receivedBody = await request.json();
        return HttpResponse.json({ data: { id: 1 } }, { status: 201 });
      })
    );

    await apiClient.post('/items', { name: 'test' });
    expect(receivedBody).toEqual({ name: 'test' });
  });

  it('throws ApiError on non-ok response', async () => {
    server.use(
      http.get(`${API_URL}/api/fail`, () => {
        return HttpResponse.json(
          { statusCode: 400, message: 'Bad Request' },
          { status: 400 }
        );
      })
    );

    await expect(apiClient.get('/fail')).rejects.toMatchObject({
      statusCode: 400,
      message: 'Bad Request',
    });
  });
});
