import * as request from 'supertest';
import { getServer, tokens } from './helpers/test-state';

describe('16-users (Phase 8)', () => {
  let server: any;

  beforeAll(async () => {
    server = await getServer();
  });

  let createdUserId: string;

  // =========================================================================
  // CREATE
  // =========================================================================
  describe('POST /api/users', () => {
    it('should create a new user', async () => {
      const res = await request(server)
        .post('/api/users')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          uid: 'testuser01',
          fullName: 'Test User One',
          password: 'pass1234',
          role: 'cashier',
        })
        .expect(201);

      expect(res.body.data).toBeDefined();
      expect(res.body.data.uid).toBe('testuser01');
      expect(res.body.data.fullName).toBe('Test User One');
      expect(res.body.data.role).toBe('cashier');
      expect(res.body.data.isActive).toBe(true);
      expect(res.body.data.passwordHash).toBeUndefined();
      createdUserId = res.body.data.id;
    });

    it('should reject duplicate uid', async () => {
      await request(server)
        .post('/api/users')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({
          uid: 'testuser01',
          fullName: 'Duplicate User',
          password: 'pass1234',
          role: 'viewer',
        })
        .expect(409);
    });

    it('should reject missing required fields', async () => {
      await request(server)
        .post('/api/users')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ uid: 'incomplete' })
        .expect(400);
    });
  });

  // =========================================================================
  // LIST
  // =========================================================================
  describe('GET /api/users', () => {
    it('should return paginated user list', async () => {
      const res = await request(server)
        .get('/api/users')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(res.body.data).toBeInstanceOf(Array);
      expect(res.body.meta).toBeDefined();
      expect(res.body.meta.total).toBeGreaterThanOrEqual(1);
      // Ensure no passwordHash in any user
      for (const user of res.body.data) {
        expect(user.passwordHash).toBeUndefined();
      }
    });

    it('should search users by name', async () => {
      const res = await request(server)
        .get('/api/users?search=Test User One')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(res.body.data.length).toBeGreaterThanOrEqual(1);
      expect(res.body.data.some((u: any) => u.uid === 'testuser01')).toBe(true);
    });

    it('should filter users by role', async () => {
      const res = await request(server)
        .get('/api/users?role=cashier')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      for (const user of res.body.data) {
        expect(user.role).toBe('cashier');
      }
    });

    it('should deny access for cashier role', async () => {
      await request(server)
        .get('/api/users')
        .set('Authorization', `Bearer ${tokens.cashierToken}`)
        .expect(403);
    });
  });

  // =========================================================================
  // GET ONE
  // =========================================================================
  describe('GET /api/users/:id', () => {
    it('should return a single user without passwordHash', async () => {
      const res = await request(server)
        .get(`/api/users/${createdUserId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(res.body.data.uid).toBe('testuser01');
      expect(res.body.data.passwordHash).toBeUndefined();
    });
  });

  // =========================================================================
  // UPDATE
  // =========================================================================
  describe('PUT /api/users/:id', () => {
    it('should update user fullName and role', async () => {
      const res = await request(server)
        .put(`/api/users/${createdUserId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ fullName: 'Updated User', role: 'warehouse' })
        .expect(200);

      expect(res.body.data.fullName).toBe('Updated User');
      expect(res.body.data.role).toBe('warehouse');
    });
  });

  // =========================================================================
  // RESET PASSWORD (super_admin only)
  // =========================================================================
  describe('PUT /api/users/:id/reset-password', () => {
    it('should reset password for super_admin', async () => {
      const res = await request(server)
        .put(`/api/users/${createdUserId}/reset-password`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .send({ newPassword: 'newpass123' })
        .expect(200);

      expect(res.body.message).toContain('berhasil');
    });
  });

  // =========================================================================
  // PROTECTION RULES
  // =========================================================================
  describe('Protection rules', () => {
    it('should prevent self-delete', async () => {
      // Get admin user's ID from the users list
      const listRes = await request(server)
        .get('/api/users?search=admin')
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      const adminUser = listRes.body.data.find((u: any) => u.uid === 'admin');
      expect(adminUser).toBeDefined();

      await request(server)
        .delete(`/api/users/${adminUser.id}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(400);
    });
  });

  // =========================================================================
  // SOFT DELETE
  // =========================================================================
  describe('DELETE /api/users/:id', () => {
    it('should soft-delete (deactivate) user', async () => {
      const res = await request(server)
        .delete(`/api/users/${createdUserId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(res.body.message).toContain('dinonaktifkan');

      // Verify user is deactivated
      const check = await request(server)
        .get(`/api/users/${createdUserId}`)
        .set('Authorization', `Bearer ${tokens.adminToken}`)
        .expect(200);

      expect(check.body.data.isActive).toBe(false);
    });
  });
});
