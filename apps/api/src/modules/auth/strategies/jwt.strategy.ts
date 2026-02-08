import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { Request } from 'express';
import { PrismaService } from '../../../prisma/prisma.service';
import { JwtPayload } from '../../../common/decorators/current-user.decorator';

/**
 * Passport JWT strategy that:
 * 1. Extracts the token from the `access_token` HttpOnly cookie first.
 * 2. Falls back to the Authorization: Bearer header for non-browser clients.
 * 3. Validates that the user still exists and is active on every request.
 */
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    private readonly prisma: PrismaService,
    configService: ConfigService,
  ) {
    const jwtSecret = configService.get<string>('JWT_SECRET');
    if (!jwtSecret) {
      throw new Error(
        'JWT_SECRET is not defined. Set it in your environment variables.',
      );
    }

    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        // 1. Cookie extractor (primary — for browser clients)
        (req: Request): string | null => {
          const token = req?.cookies?.access_token;
          return typeof token === 'string' && token.length > 0 ? token : null;
        },
        // 2. Bearer header extractor (fallback — for API clients / mobile)
        ExtractJwt.fromAuthHeaderAsBearerToken(),
      ]),
      ignoreExpiration: false,
      secretOrKey: jwtSecret,
    });
  }

  /**
   * Called by Passport after the token signature is verified and decoded.
   * We perform a live check against the database to ensure the user
   * hasn't been deactivated since the token was issued.
   */
  async validate(payload: JwtPayload): Promise<JwtPayload> {
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, isActive: true },
    });

    if (!user) {
      throw new UnauthorizedException('User tidak ditemukan');
    }

    if (!user.isActive) {
      throw new UnauthorizedException(
        'Akun dinonaktifkan. Hubungi administrator.',
      );
    }

    // Return the payload — attached to request.user by Passport
    return payload;
  }
}
