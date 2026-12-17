import { Response } from 'express';
import { Prisma } from '@prisma/client';

/**
 * One ownership rule for every resource.
 *
 * A site belongs to the user who created it, a panel belongs to its site's owner, and
 * an inspection belongs to its panel's site owner or to the user who recorded it.
 * A record outside that scope answers 404 rather than 403: a stranger must not be able
 * to tell an existing record from a missing one.
 */

export const notFound = (res: Response, what: string) =>
  res.status(404).json({ success: false, error: `${what} not found` });

export const siteScope = (userId: string): Prisma.SolarSiteWhereInput => ({ userId });

export const panelScope = (userId: string): Prisma.SolarPanelWhereInput => ({ site: { userId } });

export const inspectionScope = (userId: string): Prisma.InspectionWhereInput => ({
  OR: [{ userId }, { panel: { site: { userId } } }],
});

export const measurementScope = (userId: string): Prisma.MeasurementWhereInput => ({
  panel: { site: { userId } },
});
