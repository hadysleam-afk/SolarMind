import { Response, NextFunction } from 'express';
import { MeterKey } from '../lib/plans';
import { assertWithinLimit } from '../lib/subscription';
import { OrgRequest } from './org';

/**
 * Enforce one plan limit before the request does any work.
 *
 * Placed in the route's middleware chain, ahead of uploads and writes, so a refused
 * request never reaches the database and never writes a file to disk.
 */
export const enforceLimit = (meter: MeterKey) => {
  return async (req: OrgRequest, res: Response, next: NextFunction) => {
    try {
      await assertWithinLimit(req.org!.id, meter);
      return next();
    } catch (err) {
      return next(err);
    }
  };
};
