import {
  BadRequestException,
  Injectable,
  Logger,
  OnModuleDestroy,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import Redis from 'ioredis';
import { PrismaService } from '../../prisma/prisma.service';
import { JwtPayload } from '../../common/decorators/current-user.decorator';
import { User, UserRole } from '@prisma/client';

/** Shape returned to controllers after a successful login / refresh. */
export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

/** Bcrypt cost factor — 12 rounds (2^12 iterations). */
const BCRYPT_ROUNDS = 12;

/** Redis key prefix for stored refresh tokens. */
const REFRESH_PREFIX = 'refresh:';

/** Redis key prefix for blacklisted (revoked) refresh tokens. */
const BLACKLIST_PREFIX = 'bl:';

@Injectable()
export class AuthService implements OnModuleDestroy {
  private readonly logger = new Logger(AuthService.name);
  private readonly redis: Redis;
  private readonly accessTokenTtl: number; // seconds
  private readonly refreshTokenTtl: number; // seconds

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {
    // ------------------------------------------------------------------
    // Redis connection
    // ------------------------------------------------------------------
    const redisUrl = this.config.get<string>('REDIS_URL', 'redis://localhost:6379');
    this.redis = new Redis(redisUrl, {
      maxRetriesPerRequest: 3,
      lazyConnect: true,
    });

    this.redis.on('error', (err) => {
      this.logger.error(`Redis connection error: ${err.message}`);
    });

    // Connect eagerly but don't block the constructor
    void this.redis.connect().catch((err) => {
      this.logger.error(`Redis initial connect failed: ${err.message}`);
    });

    // ------------------------------------------------------------------
    // Token TTLs (configurable via env, sensible defaults)
    // ------------------------------------------------------------------
    this.accessTokenTtl = this.config.get<number>('JWT_ACCESS_TTL', 900); // 15 min
    this.refreshTokenTtl = this.config.get<number>('JWT_REFRESH_TTL', 604800); // 7 days
  }

  async onModuleDestroy() {
    await this.redis.quit();
  }

  // ====================================================================
  // Public API
  // ====================================================================

  /**
   * Authenticate user by uid + password and return a token pair.
   */
  async login(uid: string, password: string): Promise<TokenPair & { user: Omit<User, 'passwordHash'> }> {
    const user = await this.validateUser(uid, password);
    const tokens = await this.generateTokens(user);

    // Persist refresh token in Redis so we can revoke it later
    await this.storeRefreshToken(user.id, tokens.refreshToken);

    // Update last login timestamp
    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    // Strip the password hash before returning
    const { passwordHash: _, ...safeUser } = user;

    return { ...tokens, user: safeUser };
  }

  /**
   * Issue a new access token (and optionally rotate the refresh token)
   * given a valid, non-revoked refresh token.
   */
  async refreshToken(refreshToken: string): Promise<TokenPair> {
    // 1. Verify the refresh token hasn't been blacklisted
    const isBlacklisted = await this.redis.exists(
      `${BLACKLIST_PREFIX}${refreshToken}`,
    );
    if (isBlacklisted) {
      throw new UnauthorizedException('Refresh token telah dicabut');
    }

    // 2. Verify signature & decode
    let payload: JwtPayload;
    try {
      payload = this.jwt.verify<JwtPayload>(refreshToken, {
        secret: this.config.get<string>('JWT_REFRESH_SECRET'),
      });
    } catch {
      throw new UnauthorizedException('Refresh token tidak valid atau kedaluwarsa');
    }

    // 3. Check user is still active
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException('User tidak ditemukan atau dinonaktifkan');
    }

    // 4. Revoke old refresh token (one-time use / rotation)
    await this.revokeRefreshToken(refreshToken);

    // 5. Issue fresh pair
    const tokens = await this.generateTokens(user);
    await this.storeRefreshToken(user.id, tokens.refreshToken);

    return tokens;
  }

  /**
   * Change password for an authenticated user.
   */
  async changePassword(
    userId: string,
    oldPassword: string,
    newPassword: string,
  ): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new BadRequestException('User tidak ditemukan');
    }

    const passwordValid = await bcrypt.compare(oldPassword, user.passwordHash);
    if (!passwordValid) {
      throw new BadRequestException('Password lama salah');
    }

    const newHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);

    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash: newHash },
    });

    // Revoke all refresh tokens for this user (force re-login everywhere)
    await this.revokeAllUserTokens(userId);
  }

  /**
   * Revoke a specific refresh token (logout).
   */
  async logout(refreshToken: string): Promise<void> {
    await this.revokeRefreshToken(refreshToken);
  }

  // ====================================================================
  // Internal helpers
  // ====================================================================

  /**
   * Find user by uid and compare bcrypt password.
   * Returns the full User record on success; throws on failure.
   */
  async validateUser(uid: string, password: string): Promise<User> {
    const user = await this.prisma.user.findUnique({
      where: { uid },
    });

    if (!user) {
      // Use the same message for "not found" and "wrong password" to
      // prevent user-enumeration attacks.
      throw new UnauthorizedException('User ID atau password salah');
    }

    if (!user.isActive) {
      throw new UnauthorizedException(
        'Akun dinonaktifkan. Hubungi administrator.',
      );
    }

    const passwordValid = await bcrypt.compare(password, user.passwordHash);
    if (!passwordValid) {
      throw new UnauthorizedException('User ID atau password salah');
    }

    return user;
  }

  /**
   * Create an access + refresh token pair from a User record.
   */
  async generateTokens(user: User): Promise<TokenPair> {
    const payload: Omit<JwtPayload, 'iat' | 'exp'> = {
      sub: user.id,
      uid: user.uid,
      fullName: user.fullName,
      role: user.role,
    };

    const [accessToken, refreshToken] = await Promise.all([
      this.jwt.signAsync(payload, {
        secret: this.config.get<string>('JWT_SECRET'),
        expiresIn: this.accessTokenTtl,
      }),
      this.jwt.signAsync(payload, {
        secret: this.config.get<string>('JWT_REFRESH_SECRET'),
        expiresIn: this.refreshTokenTtl,
      }),
    ]);

    return { accessToken, refreshToken };
  }

  /**
   * Store a refresh token in Redis with the configured TTL.
   * Key format: `refresh:<userId>:<token>` so we can enumerate per-user.
   */
  private async storeRefreshToken(
    userId: string,
    token: string,
  ): Promise<void> {
    const key = `${REFRESH_PREFIX}${userId}:${token}`;
    await this.redis.set(key, '1', 'EX', this.refreshTokenTtl);
  }

  /**
   * Blacklist a specific refresh token for its remaining TTL.
   */
  private async revokeRefreshToken(token: string): Promise<void> {
    try {
      // Decode without verification to get the user ID and expiry
      const decoded = this.jwt.decode(token) as JwtPayload & { exp: number } | null;
      if (!decoded) return;

      // Remove from stored tokens
      const storeKey = `${REFRESH_PREFIX}${decoded.sub}:${token}`;
      await this.redis.del(storeKey);

      // Add to blacklist until the token would naturally expire
      const now = Math.floor(Date.now() / 1000);
      const remainingTtl = Math.max(decoded.exp - now, 0);

      if (remainingTtl > 0) {
        await this.redis.set(
          `${BLACKLIST_PREFIX}${token}`,
          '1',
          'EX',
          remainingTtl,
        );
      }
    } catch (err) {
      this.logger.warn(`Failed to revoke refresh token: ${(err as Error).message}`);
    }
  }

  /**
   * Revoke ALL refresh tokens for a given user (e.g. after password change).
   * Scans Redis for keys matching `refresh:<userId>:*` and deletes + blacklists them.
   */
  private async revokeAllUserTokens(userId: string): Promise<void> {
    const pattern = `${REFRESH_PREFIX}${userId}:*`;
    let cursor = '0';

    do {
      const [nextCursor, keys] = await this.redis.scan(
        cursor,
        'MATCH',
        pattern,
        'COUNT',
        100,
      );
      cursor = nextCursor;

      if (keys.length > 0) {
        // Extract tokens from keys and blacklist each one
        for (const key of keys) {
          const token = key.replace(`${REFRESH_PREFIX}${userId}:`, '');
          await this.revokeRefreshToken(token);
        }
        // Bulk-delete the stored keys
        await this.redis.del(...keys);
      }
    } while (cursor !== '0');
  }

  // ====================================================================
  // Permissions
  // ====================================================================

  /**
   * Return the effective permissions for a given user, combining:
   *  - Base permissions from the Permission table (by user role)
   *  - Per-user overrides from UserPermissionOverride
   *
   * Mirrors VB6 FrmMenu.frm:1199-1243 where each user's menu access
   * is resolved from the global `Menu` table plus per-user overrides.
   */
  async getEffectivePermissions(userId: string): Promise<{
    role: UserRole;
    basePermissions: { resource: string; action: string }[];
    overrides: { resource: string; action: string; granted: boolean }[];
    effectivePermissions: { resource: string; action: string; granted: boolean }[];
  }> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { role: true },
    });

    if (!user) {
      throw new UnauthorizedException('User tidak ditemukan');
    }

    // 1. Base permissions for the user's role
    const basePermissions = await this.prisma.permission.findMany({
      where: { role: user.role },
      select: { resource: true, action: true },
    });

    // 2. Per-user overrides
    const overrides = await this.prisma.userPermissionOverride.findMany({
      where: { userId },
      select: { resource: true, action: true, granted: true },
    });

    // 3. Merge: start with base permissions, apply overrides
    const permMap = new Map<string, { resource: string; action: string; granted: boolean }>();

    // Add all base permissions as granted
    for (const bp of basePermissions) {
      const key = `${bp.resource}::${bp.action}`;
      permMap.set(key, { resource: bp.resource, action: bp.action, granted: true });
    }

    // Apply overrides (grant new permissions or revoke existing ones)
    for (const ov of overrides) {
      const key = `${ov.resource}::${ov.action}`;
      permMap.set(key, { resource: ov.resource, action: ov.action, granted: ov.granted });
    }

    const effectivePermissions = Array.from(permMap.values());

    return {
      role: user.role,
      basePermissions,
      overrides,
      effectivePermissions,
    };
  }

  /** Expose TTL values for the controller to set cookie max-age. */
  get accessTtlSeconds(): number {
    return this.accessTokenTtl;
  }

  get refreshTtlSeconds(): number {
    return this.refreshTokenTtl;
  }
}
