import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { UserRole } from '@prisma/client';

/**
 * Payload shape embedded in the JWT and attached to request.user
 * by the JwtStrategy after validation.
 */
export interface JwtPayload {
  /** User UUID (primary key) */
  sub: string;
  /** User login ID */
  uid: string;
  /** Display name */
  fullName: string;
  /** Role enum value */
  role: UserRole;
  /** Token issued-at (epoch seconds) */
  iat?: number;
  /** Token expiration (epoch seconds) */
  exp?: number;
}

/**
 * Parameter decorator that extracts the authenticated user from the
 * request object. Optionally pass a property name to pluck a single field.
 *
 * @example
 * ```ts
 * @Get('me')
 * getProfile(@CurrentUser() user: JwtPayload) { ... }
 *
 * @Get('my-id')
 * getId(@CurrentUser('sub') userId: string) { ... }
 * ```
 */
export const CurrentUser = createParamDecorator(
  (data: keyof JwtPayload | undefined, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest();
    const user = request.user as JwtPayload;

    if (!user) {
      return null;
    }

    return data ? user[data] : user;
  },
);
