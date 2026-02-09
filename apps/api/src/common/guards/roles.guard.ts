import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UserRole } from '@prisma/client';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { JwtPayload } from '../decorators/current-user.decorator';
import { RESOURCE_KEY, ResourceMeta } from '../decorators/resource.decorator';
import { PrismaService } from '../../prisma/prisma.service';

/**
 * Role-based access control guard with per-user permission overrides.
 *
 * Evaluation order:
 *  1. Public routes bypass all checks.
 *  2. If @Resource() metadata exists, look up UserPermissionOverride for the
 *     authenticated user. A matching override with `granted: false` denies
 *     access even if the role would allow it; `granted: true` allows access
 *     even if the role would deny it.
 *  3. Fall back to the role-based check via @Roles() decorator. If no
 *     @Roles() is applied, any authenticated user can access.
 *
 * This mirrors the VB6 FrmMenu.frm:1199-1243 per-user menu access via the
 * `Menu` table — admin can grant or revoke specific permissions per user.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    // ── 1. Public routes bypass role checks ─────────────────────────
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }

    // ── 2. Extract authenticated user ───────────────────────────────
    const request = context.switchToHttp().getRequest();
    const user = request.user as JwtPayload;

    if (!user) {
      throw new ForbiddenException('Akses ditolak: user tidak ditemukan');
    }

    // ── 3. Check per-user permission overrides ──────────────────────
    const resourceMeta = this.reflector.getAllAndOverride<ResourceMeta>(
      RESOURCE_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (resourceMeta && user.sub) {
      const override = await this.prisma.userPermissionOverride.findUnique({
        where: {
          userId_resource_action: {
            userId: user.sub,
            resource: resourceMeta.resource,
            action: resourceMeta.action,
          },
        },
      });

      if (override) {
        if (!override.granted) {
          throw new ForbiddenException(
            'Akses ditolak: izin ditarik oleh admin',
          );
        }
        // Override grants access regardless of role
        return true;
      }
    }

    // ── 4. Fall back to role-based check ────────────────────────────
    const requiredRoles = this.reflector.getAllAndOverride<UserRole[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );

    // No @Roles() decorator means any authenticated user can access
    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const hasRole = requiredRoles.includes(user.role);

    if (!hasRole) {
      throw new ForbiddenException(
        `Akses ditolak: membutuhkan salah satu role [${requiredRoles.join(', ')}]`,
      );
    }

    return true;
  }
}
