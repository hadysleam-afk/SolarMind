import crypto from 'crypto';
import { Router, Response, NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { authenticate } from '../middleware/auth';
import { requireOrg, requireOrgRole, OrgRequest } from '../middleware/org';
import { ApiError } from '../lib/errors';
import { monthStart, readSubscription } from '../lib/subscription';
import {
  PAID_PLAN_KEYS,
  PLAN_CATALOG,
  PlanKey,
  isPlanKey,
  planDefinition,
  publicPlanCatalog,
} from '../lib/plans';

const router = Router();

/** Where a company writes when it wants its plan switched on. */
const BILLING_CONTACT = process.env.BILLING_CONTACT_EMAIL || 'hadysleam@gmail.com';

/**
 * Manual activation. There is no payment gateway in this build, so an invoice is marked
 * paid by us, not by the browser. Without BILLING_ADMIN_KEY set the activation route does
 * not exist at all, which is the safe default.
 */
const BILLING_ADMIN_KEY = process.env.BILLING_ADMIN_KEY?.trim();

const planSchema = z.object({ plan: z.string() });

const billingSchema = z.object({
  billingEmail: z.string().email('Invalid email address').nullable().optional(),
  billingNote: z.string().max(500).nullable().optional(),
});

const activateSchema = z.object({ invoiceId: z.string().uuid('Invalid invoice ID') });

const nextMonthStart = (from: Date): Date =>
  new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + 1, 1));

const invoiceNumber = (now = new Date()): string => {
  const stamp = `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
  return `INV-${stamp}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
};

interface InvoiceRow {
  id: string;
  number: string;
  plan: string;
  periodStart: Date;
  periodEnd: Date;
  amount: number | null;
  currency: string;
  status: string;
  issuedAt: Date;
  dueAt: Date | null;
  paidAt: Date | null;
  note: string | null;
}

const invoiceView = (invoice: InvoiceRow) => ({
  id: invoice.id,
  number: invoice.number,
  plan: invoice.plan,
  planName: planDefinition(invoice.plan).name,
  periodStart: invoice.periodStart.toISOString(),
  periodEnd: invoice.periodEnd.toISOString(),
  amount: invoice.amount,
  currency: invoice.currency,
  status: invoice.status,
  issuedAt: invoice.issuedAt.toISOString(),
  dueAt: invoice.dueAt ? invoice.dueAt.toISOString() : null,
  paidAt: invoice.paidAt ? invoice.paidAt.toISOString() : null,
  note: invoice.note,
});

const invoicesFor = async (orgId: string) => {
  const rows = await prisma.invoice.findMany({ where: { orgId }, orderBy: { issuedAt: 'desc' } });
  return rows.map(invoiceView);
};

/** Issue one invoice for a plan and period, reusing the one that already exists. */
const issueInvoice = async (
  orgId: string,
  plan: PlanKey,
  periodStart: Date,
  periodEnd: Date,
  note?: string
) => {
  const definition = planDefinition(plan);
  const existing = await prisma.invoice.findFirst({ where: { orgId, plan, periodStart } });
  if (existing) return existing;

  return prisma.invoice.create({
    data: {
      orgId,
      number: invoiceNumber(),
      plan,
      periodStart,
      periodEnd,
      amount: definition.pricePerMonth,
      currency: definition.currency,
      status: 'DUE',
      dueAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
      note,
    },
  });
};

// GET /api/v1/billing - plan, usage against every limit, and what the company owes
router.get('/', authenticate, requireOrg, async (req: OrgRequest, res: Response, next: NextFunction) => {
  try {
    const orgId = req.org!.id;
    const [subscription, org, invoices] = await Promise.all([
      readSubscription(orgId),
      prisma.organization.findUnique({
        where: { id: orgId },
        select: { billingEmail: true, billingNote: true },
      }),
      invoicesFor(orgId),
    ]);

    return res.json({
      success: true,
      data: {
        subscription,
        plans: publicPlanCatalog(),
        invoices,
        billing: {
          email: org?.billingEmail ?? null,
          note: org?.billingNote ?? null,
          contact: BILLING_CONTACT,
          method: 'Bank transfer',
          howToActivate:
            'Send the invoice number to the address below. We confirm the transfer and switch the plan on, usually the same working day. Nothing is charged automatically and no card is stored.',
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/v1/billing - who the invoices are addressed to (owner only)
router.patch(
  '/',
  authenticate,
  requireOrg,
  requireOrgRole(['OWNER']),
  async (req: OrgRequest, res: Response, next: NextFunction) => {
    try {
      const data = billingSchema.parse(req.body);
      const org = await prisma.organization.update({
        where: { id: req.org!.id },
        data: {
          billingEmail: data.billingEmail ?? undefined,
          billingNote: data.billingNote ?? undefined,
        },
        select: { billingEmail: true, billingNote: true },
      });

      return res.json({ success: true, data: { billing: org } });
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/v1/billing/plan - ask for a plan; this issues the invoice, never a charge
router.post(
  '/plan',
  authenticate,
  requireOrg,
  requireOrgRole(['OWNER']),
  async (req: OrgRequest, res: Response, next: NextFunction) => {
    try {
      const { plan } = planSchema.parse(req.body);

      if (!isPlanKey(plan) || !PAID_PLAN_KEYS.includes(plan)) {
        throw new ApiError(
          400,
          'Choose Starter, Growth or Enterprise. The trial is not something a company can pick.',
          'INVALID_PLAN'
        );
      }

      const subscription = await readSubscription(req.org!.id);

      if (subscription.plan === plan && subscription.status === 'ACTIVE') {
        throw new ApiError(409, `This company is already on ${planDefinition(plan).name}.`, 'ALREADY_ON_PLAN');
      }

      const periodStart = monthStart();
      const invoice = await issueInvoice(
        req.org!.id,
        plan,
        periodStart,
        nextMonthStart(periodStart),
        'Issued from the subscription page.'
      );

      const organization = await prisma.organization.update({
        where: { id: req.org!.id },
        data: { requestedPlan: plan },
        select: { requestedPlan: true },
      });

      const definition = PLAN_CATALOG[plan];

      return res.status(201).json({
        success: true,
        message:
          definition.pricePerMonth === null
            ? `${definition.name} is quoted per portfolio. We have your request and will send the quote.`
            : `Invoice ${invoice.number} is ready. Send it to ${BILLING_CONTACT} once the transfer is done and we switch the plan on.`,
        data: {
          invoice: invoiceView(invoice),
          requestedPlan: organization.requestedPlan,
          subscription: await readSubscription(req.org!.id),
          activation: {
            contact: BILLING_CONTACT,
            steps: [
              `Transfer ${invoice.currency} ${
                invoice.amount === null ? '(quoted)' : invoice.amount
              } quoting invoice ${invoice.number}.`,
              `Send the invoice number and the transfer receipt to ${BILLING_CONTACT}.`,
              'We switch the plan on, usually the same working day, and the limits apply immediately.',
            ],
          },
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/v1/billing/invoices - issue the invoice for the current plan and period
router.post(
  '/invoices',
  authenticate,
  requireOrg,
  requireOrgRole(['OWNER']),
  async (req: OrgRequest, res: Response, next: NextFunction) => {
    try {
      const subscription = await readSubscription(req.org!.id);

      if (subscription.plan === 'TRIAL') {
        throw new ApiError(
          400,
          'A trial is not invoiced. Choose a plan first and the invoice is created with it.',
          'TRIAL_HAS_NO_INVOICE'
        );
      }

      const periodStart = monthStart();
      const invoice = await issueInvoice(
        req.org!.id,
        subscription.plan,
        periodStart,
        nextMonthStart(periodStart)
      );

      return res.status(201).json({ success: true, data: { invoice: invoiceView(invoice) } });
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/v1/billing/activate - mark an invoice paid and switch the plan on (operator only)
router.post('/activate', async (req, res, next) => {
  try {
    if (!BILLING_ADMIN_KEY) {
      throw new ApiError(404, 'Not found', 'NOT_FOUND');
    }

    const provided = req.header('x-admin-key')?.trim();
    if (!provided || provided !== BILLING_ADMIN_KEY) {
      throw new ApiError(403, 'Forbidden', 'FORBIDDEN');
    }

    const { invoiceId } = activateSchema.parse(req.body);
    const invoice = await prisma.invoice.findUnique({ where: { id: invoiceId } });

    if (!invoice) throw new ApiError(404, 'Invoice not found', 'INVOICE_NOT_FOUND');
    if (invoice.status === 'PAID') {
      throw new ApiError(409, 'This invoice is already marked paid.', 'ALREADY_PAID');
    }

    const paid = await prisma.$transaction(async tx => {
      const updated = await tx.invoice.update({
        where: { id: invoice.id },
        data: { status: 'PAID', paidAt: new Date() },
      });

      await tx.organization.update({
        where: { id: invoice.orgId },
        data: {
          plan: invoice.plan,
          subscriptionStatus: 'ACTIVE',
          currentPeriodStart: invoice.periodStart,
          currentPeriodEnd: invoice.periodEnd,
          requestedPlan: null,
          trialEndsAt: null,
        },
      });

      return updated;
    });

    return res.json({ success: true, data: { invoice: invoiceView(paid) } });
  } catch (err) {
    next(err);
  }
});

export default router;
