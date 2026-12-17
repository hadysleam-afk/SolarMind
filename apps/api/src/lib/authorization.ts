import { Response } from 'express';
import { Prisma } from '@prisma/client';

/**
 * Every record that belongs to a company carries its orgId, and every query filters
 * on it explicitly. A record outside the caller's organization answers 404 rather
 * than 403, so a stranger cannot tell an existing record from a missing one.
 */

export const notFound = (res: Response, what: string) =>
  res.status(404).json({ success: false, error: `${what} not found` });

export const siteScope = (orgId: string): Prisma.SolarSiteWhereInput => ({ orgId });

export const panelScope = (orgId: string): Prisma.SolarPanelWhereInput => ({ orgId });

export const inspectionScope = (orgId: string): Prisma.InspectionWhereInput => ({ orgId });

export const measurementScope = (orgId: string): Prisma.MeasurementWhereInput => ({ orgId });
