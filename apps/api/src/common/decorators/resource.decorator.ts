import { SetMetadata } from '@nestjs/common';

export const RESOURCE_KEY = 'resource';

/**
 * Metadata shape attached by the @Resource() decorator.
 */
export interface ResourceMeta {
  resource: string;
  action: string;
}

/**
 * Decorator that marks an endpoint with a specific resource + action pair.
 * Used by the RolesGuard to check per-user permission overrides
 * from the UserPermissionOverride table.
 *
 * Mirrors VB6 FrmMenu.frm:1199-1243 per-user menu access via the `Menu` table.
 *
 * @param resource  The resource identifier (e.g. 'sales', 'products', 'reports')
 * @param action    The action on that resource (default: 'access')
 *
 * @example
 * ```ts
 * @Resource('sales', 'create')
 * @Post()
 * createSale() { ... }
 *
 * @Resource('products') // action defaults to 'access'
 * @Get()
 * listProducts() { ... }
 * ```
 */
export const Resource = (resource: string, action: string = 'access') =>
  SetMetadata(RESOURCE_KEY, { resource, action } as ResourceMeta);
