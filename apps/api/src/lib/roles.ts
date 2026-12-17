/**
 * Organization roles and what each one may do.
 *
 * The rules live here, on the server, and every route asks this module. The web app
 * hides controls for effect only; it never decides access.
 */
export const ORG_ROLES = ['OWNER', 'ADMIN', 'ENGINEER', 'TECHNICIAN'] as const;
export type OrgRole = (typeof ORG_ROLES)[number];

/** Roles an owner or an admin may grant to somebody else. */
export const ASSIGNABLE_ROLES: OrgRole[] = ['ADMIN', 'ENGINEER', 'TECHNICIAN'];

export const isOrgRole = (value: unknown): value is OrgRole =>
  typeof value === 'string' && (ORG_ROLES as readonly string[]).includes(value);

/** Manage the team: invite, change a role, remove somebody. */
export const canManageMembers = (role?: string | null): boolean =>
  role === 'OWNER' || role === 'ADMIN';

/** Rename the organization. */
export const canManageOrg = (role?: string | null): boolean => role === 'OWNER';

/** Create and edit sites and panels. */
export const canManageAssets = (role?: string | null): boolean =>
  role === 'OWNER' || role === 'ADMIN' || role === 'ENGINEER';

/** Delete a site, which deletes its panels and inspections. */
export const canDeleteAssets = (role?: string | null): boolean =>
  role === 'OWNER' || role === 'ADMIN';

/** Every member may run an inspection; a technician's job is exactly that. */
export const canInspect = (role?: string | null): boolean => isOrgRole(role);
