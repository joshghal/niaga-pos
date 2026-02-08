import { SetMetadata } from '@nestjs/common';
import { UserRole } from '@prisma/client';

export const ROLES_KEY = 'roles';

/**
 * Decorator that marks an endpoint as requiring one of the listed roles.
 * Used in combination with the RolesGuard.
 *
 * @example
 * ```ts
 * @Roles(UserRole.super_admin, UserRole.admin)
 * @Get('admin-only')
 * adminEndpoint() { ... }
 * ```
 */
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);
