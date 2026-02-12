import * as request from 'supertest';
import { getServer, closeApp, tokens, ids } from './helpers/test-state';

describe('Phase 14 — Promo Bulk Update', () => {
  let server: any;
  const today = () => new Date().toISOString().slice(0, 10);
  const promoIds: string[] = [];

  beforeAll(async () => {
    server = await getServer();
  });

  afterAll(async () => {
    await closeApp();
  });

  it('should create 3 test promotions for bulk update', async () => {
    for (let i = 0; i < 3; i++) {
      const res = await request(server)
        .post('/api/promotions')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          promoType: 'percentage_discount',
          categoryId: ids.createdCategoryId,
          discountPct: 5 + i,
          startDate: today(),
          endDate: '2099-12-31',
          description: `Bulk test promo ${i}`,
        })
        .expect(201);

      expect(res.body.data.id).toBeTruthy();
      promoIds.push(res.body.data.id);
    }
    expect(promoIds.length).toBe(3);
  });

  it('PUT /api/promotions/bulk → updates multiple promos', async () => {
    const res = await request(server)
      .put('/api/promotions/bulk')
      .set('Authorization', `Bearer ${tokens.adminToken}`)
      .send({
        ids: promoIds,
        updates: { discountPct: 15, description: 'Bulk updated' },
      })
      .expect(200);

    expect(res.body.data.count).toBe(3);
    expect(res.body.message).toContain('3');

    // Verify each promo was updated
    for (const id of promoIds) {
      const check = await request(server)
        .get(`/api/promotions/${id}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(Number(check.body.data.discountPct)).toBe(15);
      expect(check.body.data.description).toBe('Bulk updated');
    }
  });

  it('PUT /api/promotions/bulk → rejects non-existent IDs', async () => {
    const fakeId = '00000000-0000-4000-a000-000000000000';
    await request(server)
      .put('/api/promotions/bulk')
      .set('Authorization', `Bearer ${tokens.adminToken}`)
      .send({
        ids: [fakeId],
        updates: { discountPct: 20 },
      })
      .expect(404);
  });

  it('PUT /api/promotions/bulk → rejects mixed valid/invalid IDs', async () => {
    const fakeId = '00000000-0000-4000-a000-000000000001';
    const res = await request(server)
      .put('/api/promotions/bulk')
      .set('Authorization', `Bearer ${tokens.adminToken}`)
      .send({
        ids: [promoIds[0], fakeId],
        updates: { discountPct: 20 },
      })
      .expect(404);

    expect(res.body.message).toContain(fakeId);
  });

  it('PUT /api/promotions/bulk → requires admin role', async () => {
    await request(server)
      .put('/api/promotions/bulk')
      .set('Authorization', `Bearer ${tokens.cashierToken}`)
      .send({
        ids: promoIds,
        updates: { discountPct: 20 },
      })
      .expect(403);
  });

  it('PUT /api/promotions/bulk → validates request body', async () => {
    // Missing ids
    await request(server)
      .put('/api/promotions/bulk')
      .set('Authorization', `Bearer ${tokens.adminToken}`)
      .send({
        updates: { discountPct: 20 },
      })
      .expect(400);

    // Invalid UUID format in ids
    await request(server)
      .put('/api/promotions/bulk')
      .set('Authorization', `Bearer ${tokens.adminToken}`)
      .send({
        ids: ['not-a-uuid'],
        updates: { discountPct: 20 },
      })
      .expect(400);
  });

  // Cleanup: delete test promos
  it('should cleanup bulk test promotions', async () => {
    for (const id of promoIds) {
      await request(server)
        .delete(`/api/promotions/${id}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);
    }
  });
});
