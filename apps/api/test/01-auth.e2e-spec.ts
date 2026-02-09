import * as request from 'supertest';
import { getServer, tokens, ids } from './helpers/test-state';

describe('01-auth', () => {
  let server: any;

  beforeAll(async () => {
    server = await getServer();
  }, 30000);

  // ====================================================================
  // AUTH TESTS
  // ====================================================================
  // NOTE: Login endpoint has 5 req/min rate limit. Tests are ordered to
  // stay within the limit: 3 successful logins + 2 error cases = 5 total.
  // Change-password and logout use stored tokens (no extra login needed).
  // ====================================================================
  describe('Auth (/api/auth)', () => {

  it('POST /api/auth/login - should login admin successfully', async () => {
    const res = await request(server)
      .post('/api/auth/login')
      .send({ uid: 'admin', password: 'admin123' })
      .expect(200);

    expect(res.body).toHaveProperty('accessToken');
    expect(res.body).toHaveProperty('refreshToken');
    expect(res.body).toHaveProperty('user');
    expect(res.body.user).toHaveProperty('uid', 'admin');
    expect(res.body.user).toHaveProperty('role');
    expect(res.body.user).not.toHaveProperty('passwordHash');
    expect(typeof res.body.accessToken).toBe('string');
    expect(typeof res.body.refreshToken).toBe('string');

    tokens.adminToken = res.body.accessToken;
    tokens.adminRefreshToken = res.body.refreshToken;
  });

  it('POST /api/auth/login - should login cashier successfully', async () => {
    const res = await request(server)
      .post('/api/auth/login')
      .send({ uid: 'kasir1', password: 'kasir123' })
      .expect(200);

    expect(res.body).toHaveProperty('accessToken');
    expect(res.body).toHaveProperty('refreshToken');
    expect(res.body).toHaveProperty('user');
    expect(res.body.user).toHaveProperty('uid', 'kasir1');
    expect(res.body.user).not.toHaveProperty('passwordHash');

    tokens.cashierToken = res.body.accessToken;
  });

  it('POST /api/auth/login - should login warehouse user successfully', async () => {
    const res = await request(server)
      .post('/api/auth/login')
      .send({ uid: 'gudang1', password: 'gudang123' })
      .expect(200);

    expect(res.body).toHaveProperty('accessToken');
    expect(res.body).toHaveProperty('user');
    expect(res.body.user).toHaveProperty('uid', 'gudang1');

    tokens.warehouseToken = res.body.accessToken;
  });

  it('POST /api/auth/refresh - should refresh tokens with valid refresh token', async () => {
    const res = await request(server)
      .post('/api/auth/refresh')
      .send({ refreshToken: tokens.adminRefreshToken })
      .expect(200);

    expect(res.body).toHaveProperty('accessToken');
    expect(res.body).toHaveProperty('refreshToken');
    expect(typeof res.body.accessToken).toBe('string');
    expect(typeof res.body.refreshToken).toBe('string');

    tokens.adminToken = res.body.accessToken;
    tokens.adminRefreshToken = res.body.refreshToken;
  });

  it('POST /api/auth/refresh - should reject when no token provided', async () => {
    const res = await request(server)
      .post('/api/auth/refresh')
      .send({})
      .expect(401);

    expect(res.body).toHaveProperty('statusCode', 401);
  });

  it('PUT /api/auth/change-password - should change password successfully', async () => {
    // Use stored admin token (no login needed). Password change is
    // verified by the 200 response. Not reverting since JWT is still
    // valid for remaining tests (strategy checks user existence, not revocation).
    const res = await request(server)
      .put('/api/auth/change-password')
      .set('Authorization', `Bearer ${tokens.adminToken}`)
      .send({ oldPassword: 'admin123', newPassword: 'newadmin123' })
      .expect(200);

    expect(res.body).toHaveProperty('message');
  });

  it('POST /api/auth/logout - should logout successfully', async () => {
    // Use stored tokens. After logout, adminToken JWT is still
    // cryptographically valid (15 min TTL) — subsequent tests work
    // because JwtStrategy validates user existence, not token revocation.
    const res = await request(server)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${tokens.adminToken}`)
      .send({ refreshToken: tokens.adminRefreshToken })
      .expect(200);

    expect(res.body).toHaveProperty('message');
  });

  // Error cases — each uses 1 login attempt (2 below = 5 total with 3 above)
  it('POST /api/auth/login - should reject wrong password with 401', async () => {
    const res = await request(server)
      .post('/api/auth/login')
      .send({ uid: 'admin', password: 'wrongpassword' })
      .expect(401);

    expect(res.body).toHaveProperty('statusCode', 401);
    expect(res.body).toHaveProperty('message');
  });

  it('POST /api/auth/login - should reject non-existent user with 401', async () => {
    const res = await request(server)
      .post('/api/auth/login')
      .send({ uid: 'nonexistent_user', password: 'somepass' })
      .expect(401);

    expect(res.body).toHaveProperty('statusCode', 401);
    expect(res.body).toHaveProperty('message');
  });

  });
});
