import { Router, Response, NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { authenticate } from '../middleware/auth';
import { requireOrg, requireOrgRole, OrgRequest } from '../middleware/org';
import { notFound, siteScope } from '../lib/authorization';
import { cellTemperature } from '../lib/economics';

const router = Router();

const createSiteSchema = z.object({
  name: z.string().min(2, 'Site name must be at least 2 characters'),
  location: z.string().min(2, 'Location is required'),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  capacityKw: z.number().positive('Capacity in kW must be strictly positive'),
  installationDate: z.string().transform(str => new Date(str)),
  notes: z.string().optional(),
});


/* ---------------------------------------------------------------------------------------
 * Reading import
 *
 * An inverter or a string logger exports a day of readings as CSV. The columns are never
 * the same twice, so the caller maps them: which column is the timestamp, which is voltage,
 * current, irradiance and temperature. The same endpoint previews the file (dryRun) and then
 * imports it, so the screen can show what will be written before anything is written.
 * ------------------------------------------------------------------------------------- */

const MAX_IMPORT_ROWS = 5000;

const importSchema = z.object({
  csv: z.string().min(1, 'The CSV text is empty'),
  dryRun: z.boolean().optional(),
  panelId: z.string().optional(),
  mapping: z.object({
    timestamp: z.string().min(1),
    voltage: z.string().min(1),
    current: z.string().min(1),
    irradiance: z.string().min(1),
    temperature: z.string().min(1),
    panelCode: z.string().optional(),
  }),
});

/** Split one CSV line, honouring double quotes and doubled quotes inside them. */
const splitCsvLine = (line: string): string[] => {
  const cells: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"') {
        if (line[i + 1] === '"') { cell += '"'; i += 1; } else { quoted = false; }
      } else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { cells.push(cell); cell = ''; }
    else cell += ch;
  }
  cells.push(cell);
  return cells.map(c => c.trim());
};

interface ImportRow {
  line: number;
  panelCode: string | null;
  measuredAt: Date;
  voltage: number;
  current: number;
  irradiance: number;
  ambientTemp: number;
}

/** The physical checks a reading must pass before it is stored. */
const validateReading = (raw: {
  voltage: number; current: number; irradiance: number; temperature: number;
}): string | null => {
  if (!Number.isFinite(raw.voltage) || raw.voltage <= 0) return 'voltage must be a number above zero';
  if (!Number.isFinite(raw.current) || raw.current < 0) return 'current must be a number, zero or above';
  if (!Number.isFinite(raw.irradiance) || raw.irradiance < 0 || raw.irradiance > 1500) {
    return 'irradiance must be between 0 and 1500 W/m2';
  }
  if (!Number.isFinite(raw.temperature) || raw.temperature < -20 || raw.temperature > 90) {
    return 'temperature must be between -20 and 90 C';
  }
  return null;
};

// POST /api/v1/sites/:id/readings/import - preview (dryRun) or import a day of readings
router.post(
  '/:id/readings/import',
  authenticate,
  requireOrg,
  requireOrgRole(['ENGINEER', 'ADMIN', 'OWNER']),
  async (req: OrgRequest, res: Response, next: NextFunction) => {
    try {
      const body = importSchema.parse(req.body);
      const orgId = req.org!.id;

      const site = await prisma.solarSite.findFirst({ where: { id: req.params.id, ...siteScope(orgId) } });
      if (!site) return notFound(res, 'Solar site');

      const lines = body.csv.split(/\r?\n/).filter(line => line.trim().length > 0);
      if (lines.length < 2) {
        return res.status(400).json({ success: false, error: 'The file needs a header row and at least one reading.' });
      }
      const headers = splitCsvLine(lines[0]);
      const index = (name: string) => headers.findIndex(h => h.toLowerCase() === name.trim().toLowerCase());

      const columns: Record<string, number> = {};
      for (const [field, header] of Object.entries(body.mapping)) {
        if (!header) continue;
        const at = index(header);
        if (at < 0) {
          return res.status(400).json({
            success: false,
            error: `Column "${header}" (mapped to ${field}) is not in the file. The file has: ${headers.join(', ')}`,
          });
        }
        columns[field] = at;
      }

      const dataLines = lines.slice(1);
      if (dataLines.length > MAX_IMPORT_ROWS) {
        return res.status(400).json({
          success: false,
          error: `The file has ${dataLines.length} readings; the limit for one import is ${MAX_IMPORT_ROWS}. Split it into days.`,
        });
      }

      // Panels are resolved by code when the file carries one, otherwise the caller names the
      // panel. Either way the panel must belong to this company and this site.
      const panels = await prisma.solarPanel.findMany({
        where: { orgId, siteId: site.id },
        select: { id: true, panelCode: true, surfaceAreaM2: true },
      });
      const panelByCode = new Map(panels.map(p => [p.panelCode.toLowerCase(), p]));
      const singlePanel = body.panelId ? panels.find(p => p.id === body.panelId) : undefined;
      if (body.panelId && !singlePanel) {
        return res.status(400).json({ success: false, error: 'That panel is not part of this site.' });
      }
      if (!singlePanel && !body.mapping.panelCode) {
        return res.status(400).json({
          success: false,
          error: 'Name a panel for the whole file, or map a panel-code column.',
        });
      }

      const valid: Array<ImportRow & { panelId: string; surfaceAreaM2: number }> = [];
      const errors: Array<{ line: number; error: string }> = [];
      const preview: Array<Record<string, string | number>> = [];

      dataLines.forEach((line, i) => {
        const lineNumber = i + 2; // 1-based, counting the header
        const cells = splitCsvLine(line);
        const read = (field: string) => (columns[field] !== undefined ? cells[columns[field]] ?? '' : '');

        const panelCode = columns.panelCode !== undefined ? read('panelCode') : '';
        const panel = body.mapping.panelCode
          ? panelByCode.get(panelCode.toLowerCase())
          : singlePanel;

        const timestampText = read('timestamp');
        const measuredAt = new Date(timestampText);
        const voltage = Number(read('voltage'));
        const current = Number(read('current'));
        const irradiance = Number(read('irradiance'));
        const temperature = Number(read('temperature'));

        if (preview.length < 20) {
          preview.push({ line: lineNumber, timestamp: timestampText, voltage, current, irradiance, temperature, panelCode });
        }

        if (!panel) {
          errors.push({ line: lineNumber, error: panelCode ? `unknown panel code "${panelCode}"` : 'no panel resolved' });
          return;
        }
        if (Number.isNaN(measuredAt.getTime())) {
          errors.push({ line: lineNumber, error: `timestamp "${timestampText}" is not a date` });
          return;
        }
        const problem = validateReading({ voltage, current, irradiance, temperature });
        if (problem) {
          errors.push({ line: lineNumber, error: problem });
          return;
        }

        valid.push({
          line: lineNumber,
          panelId: panel.id,
          panelCode: panel.panelCode,
          surfaceAreaM2: panel.surfaceAreaM2,
          measuredAt,
          voltage,
          current,
          irradiance,
          ambientTemp: temperature,
        });
      });

      const summary = {
        totalRows: dataLines.length,
        validRows: valid.length,
        rejectedRows: errors.length,
        headers,
        preview,
        errors: errors.slice(0, 50),
      };

      if (body.dryRun !== false) {
        return res.json({ success: true, data: { ...summary, imported: 0, dryRun: true } });
      }
      if (valid.length === 0) {
        return res.status(400).json({ success: false, error: 'No row passed validation, so nothing was imported.', data: summary });
      }

      // The physics is first-principles and local: measured power is volts times amps, the
      // sunlight falling on the module is irradiance times its area, and efficiency is the
      // ratio. Cell temperature is an estimate from the ambient reading, and it is stored as
      // an estimate, not as a measurement.
      const rows = valid.map(r => {
        const electricalPower = r.voltage * r.current;
        const solarInputPower = r.irradiance * r.surfaceAreaM2;
        const efficiencyPercent = solarInputPower > 0 ? (electricalPower / solarInputPower) * 100 : 0;
        return {
          panelId: r.panelId,
          orgId,
          voltage: r.voltage,
          current: r.current,
          irradiance: r.irradiance,
          ambientTemp: r.ambientTemp,
          ambientTempAssumed: false,
          cellTemp: cellTemperature(r.ambientTemp, r.irradiance),
          electricalPower,
          solarInputPower,
          efficiencyPercent,
          isSimulated: false,
          measuredAt: r.measuredAt,
        };
      });

      const result = await prisma.measurement.createMany({ data: rows });

      return res.status(201).json({
        success: true,
        data: { ...summary, imported: result.count, dryRun: false },
      });
    } catch (err) {
      next(err);
    }
  }
);

// GET /api/v1/sites - the caller's own sites only
router.get('/', authenticate, requireOrg, async (req: OrgRequest, res: Response, next: NextFunction) => {
  try {
    const sites = await prisma.solarSite.findMany({
      where: siteScope(req.org!.id),
      include: {
        _count: {
          select: { panels: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return res.json({
      success: true,
      data: sites.map(s => ({
        ...s,
        panelCount: s._count.panels,
      })),
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/sites/:id
router.get('/:id', authenticate, requireOrg, async (req: OrgRequest, res: Response, next: NextFunction) => {
  try {
    const site = await prisma.solarSite.findFirst({
      where: { id: req.params.id, ...siteScope(req.org!.id) },
      include: {
        panels: {
          orderBy: { panelCode: 'asc' },
          include: {
            _count: {
              select: { inspections: true, measurements: true },
            },
          },
        },
      },
    });

    if (!site) {
      return notFound(res, 'Solar site');
    }

    return res.json({ success: true, data: site });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/sites
router.post(
  '/',
  authenticate,
  requireOrg,
  requireOrgRole(['OWNER', 'ADMIN', 'ENGINEER']),
  async (req: OrgRequest, res: Response, next: NextFunction) => {
  try {
    const data = createSiteSchema.parse(req.body);
    const userId = req.user!.id;
    const orgId = req.org!.id;

    const site = await prisma.solarSite.create({
      data: {
        ...data,
        userId,
        orgId,
      },
    });

    return res.status(201).json({
      success: true,
      message: 'Solar site created successfully',
      data: site,
    });
  } catch (err) {
    next(err);
  }
});

// PUT /api/v1/sites/:id
router.put(
  '/:id',
  authenticate,
  requireOrg,
  requireOrgRole(['OWNER', 'ADMIN', 'ENGINEER']),
  async (req: OrgRequest, res: Response, next: NextFunction) => {
  try {
    const data = createSiteSchema.partial().parse(req.body);

    const owned = await prisma.solarSite.findFirst({
      where: { id: req.params.id, ...siteScope(req.org!.id) },
      select: { id: true },
    });

    if (!owned) {
      return notFound(res, 'Solar site');
    }

    const site = await prisma.solarSite.update({
      where: { id: owned.id },
      data,
    });

    return res.json({
      success: true,
      message: 'Solar site updated successfully',
      data: site,
    });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/v1/sites/:id
router.delete(
  '/:id',
  authenticate,
  requireOrg,
  requireOrgRole(['OWNER', 'ADMIN']),
  async (req: OrgRequest, res: Response, next: NextFunction) => {
  try {
    const owned = await prisma.solarSite.findFirst({
      where: { id: req.params.id, ...siteScope(req.org!.id) },
      select: { id: true },
    });

    if (!owned) {
      return notFound(res, 'Solar site');
    }

    await prisma.solarSite.delete({ where: { id: owned.id } });

    return res.json({
      success: true,
      message: 'Solar site and associated panels deleted successfully',
    });
  } catch (err) {
    next(err);
  }
});

export default router;
