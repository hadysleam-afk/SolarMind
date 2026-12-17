import { Response, NextFunction } from 'express';
import { prisma } from '../lib/prisma';
import { AuthRequest } from './auth';
import { OrgRole } from '../lib/roles';

export interface OrgRequest extends AuthRequest {
  org?: { id: string; name: string; role: string };
}

/**
 * Resolve the caller's organization and role, straight from the database.
 *
 * The token names a user, not a company: membership is read on every request so a
 * role change or a removal takes effect immediately.
 */
export const requireOrg = async (req: OrgRequest, res: Response, next: NextFunction) => {
  try {
    const membership = await prisma.membership.findUnique({
      where: { userId: req.user!.id },
      include: { org: { select: { id: true, name: true } } },
    });

    if (!membership) {
      return res.status(403).json({
        success: false,
        error: 'This account is not attached to an organization',
      });
    }

    req.org = { id: membership.orgId, name: membership.org.name, role: membership.role };
    return next();
  } catch (err) {
    return next(err);
  }
};

/** Require one of the given organization roles. Runs after requireOrg. */
export const requireOrgRole = (roles: OrgRole[]) => {
  return (req: OrgRequest, res: Response, next: NextFunction) => {
    const role = req.org?.role;
    if (!role || !roles.includes(role as OrgRole)) {
      return res.status(403).json({
        success: false,
        error: `Forbidden: requires one of the following organization roles: ${roles.join(', ')}`,
      });
    }
    return next();
  };
};
