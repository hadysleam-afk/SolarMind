/**
 * What a company is entitled to right now, and the one place a limit is enforced.
 *
 * Usage is counted from the records themselves on every check, never from a counter we
 * keep: a counter drifts the first time a record is deleted by hand, and then a company
 * pays for seats it does not have. The counts are four indexed counts on one company.
 */

import { prisma } from './prisma';
import { ApiError } from './errors';
import {
  MeterKey,
  PlanDefinition,
  PlanKey,
  PlanLimits,
  TRIAL_DAYS,
  meterLabel,
  planDefinition,
  suggestedUpgrade,
} from './plans';

export interface Usage {
  sites: number;
  panels: number;
  members: number;
  /** Invitations that have been sent and not yet accepted: they hold a seat. */
  pendingInvites: number;
  inspectionsPerMonth: number;
}

export type SubscriptionStatus = 'TRIALING' | 'ACTIVE' | 'TRIAL_EXPIRED' | 'PAST_DUE' | 'CANCELED';

export interface SubscriptionState {
  plan: PlanKey;
  planName: string;
  status: SubscriptionStatus;
  trialEndsAt: string | null;
  trialDaysLeft: number | null;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  requestedPlan: PlanKey | null;
  limits: PlanLimits;
  usage: Usage;
}

/** First instant of the current month, in UTC, which is the billing period we count in. */
export const monthStart = (now = new Date()): Date =>
  new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

/** A company created today starts a trial that ends TRIAL_DAYS from now. */
export const trialWindow = (now = new Date()): { trialEndsAt: Date; currentPeriodEnd: Date } => {
  const trialEndsAt = new Date(now.getTime() + TRIAL_DAYS * 24 * 60 * 60 * 1000);
  return { trialEndsAt, currentPeriodEnd: trialEndsAt };
};

export const readUsage = async (orgId: string): Promise<Usage> => {
  const [sites, panels, members, pendingInvites, inspectionsPerMonth] = await Promise.all([
    prisma.solarSite.count({ where: { orgId } }),
    prisma.solarPanel.count({ where: { orgId } }),
    prisma.membership.count({ where: { orgId } }),
    prisma.invitation.count({
      where: {
        orgId,
        acceptedAt: null,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
    }),
    prisma.inspection.count({ where: { orgId, createdAt: { gte: monthStart() } } }),
  ]);

  return { sites, panels, members, pendingInvites, inspectionsPerMonth };
};

const statusOf = (
  plan: string,
  subscriptionStatus: string,
  trialEndsAt: Date | null,
  now = new Date()
): SubscriptionStatus => {
  if (plan === 'TRIAL') {
    if (trialEndsAt && trialEndsAt.getTime() <= now.getTime()) return 'TRIAL_EXPIRED';
    return 'TRIALING';
  }
  if (subscriptionStatus === 'PAST_DUE') return 'PAST_DUE';
  if (subscriptionStatus === 'CANCELED') return 'CANCELED';
  return 'ACTIVE';
};

export const readSubscription = async (orgId: string): Promise<SubscriptionState> => {
  const org = await prisma.organization.findUnique({
    where: { id: orgId },
    select: {
      plan: true,
      subscriptionStatus: true,
      trialEndsAt: true,
      currentPeriodStart: true,
      currentPeriodEnd: true,
      requestedPlan: true,
    },
  });

  if (!org) {
    throw new ApiError(404, 'Company not found', 'ORG_NOT_FOUND');
  }

  const usage = await readUsage(orgId);
  const plan = planDefinition(org.plan);
  const now = new Date();
  const trialDaysLeft =
    org.plan === 'TRIAL' && org.trialEndsAt
      ? Math.max(0, Math.ceil((org.trialEndsAt.getTime() - now.getTime()) / (24 * 60 * 60 * 1000)))
      : null;

  return {
    plan: plan.key,
    planName: plan.name,
    status: statusOf(org.plan, org.subscriptionStatus, org.trialEndsAt, now),
    trialEndsAt: org.trialEndsAt ? org.trialEndsAt.toISOString() : null,
    trialDaysLeft,
    currentPeriodStart: org.currentPeriodStart ? org.currentPeriodStart.toISOString() : null,
    currentPeriodEnd: org.currentPeriodEnd ? org.currentPeriodEnd.toISOString() : null,
    requestedPlan: org.requestedPlan && org.requestedPlan !== org.plan ? (org.requestedPlan as PlanKey) : null,
    limits: plan.limits,
    usage,
  };
};

/** How many of this meter are in use, counting a pending invitation as a taken seat. */
export const usedFor = (usage: Usage, meter: MeterKey): number =>
  meter === 'members' ? usage.members + usage.pendingInvites : usage[meter];

const formatDate = (value: Date | string | null): string => {
  if (!value) return '';
  const date = typeof value === 'string' ? new Date(value) : value;
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
};

const upgradeSentence = (plan: PlanDefinition, meter: MeterKey): string => {
  const next = suggestedUpgrade(plan.key, meter);
  if (!next) return 'Contact us and we will raise the limit for your portfolio.';
  const priceText =
    next.pricePerMonth === null ? 'quoted per portfolio' : `${next.currency} ${next.pricePerMonth} a month`;
  return `Moving to ${next.name} (${next.limits[meter].toLocaleString('en-US')} ${meterLabel(
    meter,
    next.limits[meter]
  )}, ${priceText}) takes about a minute on the Subscription page.`;
};

/**
 * Refuse a write that would go past the company's plan.
 *
 * Thrown as an ApiError with a code the web app can act on, and a message written for the
 * person reading it: what the limit is, what they have, and the two things they can do.
 */
export const assertWithinLimit = async (orgId: string, meter: MeterKey): Promise<void> => {
  const subscription = await readSubscription(orgId);

  if (subscription.status === 'TRIAL_EXPIRED') {
    throw new ApiError(
      402,
      `Your ${TRIAL_DAYS}-day trial ended on ${formatDate(subscription.trialEndsAt)}. ` +
        'Nothing you recorded has been removed, and your reports and work orders still open. ' +
        'Choose a plan on the Subscription page to keep adding records; we switch it on for you, usually the same working day.',
      'TRIAL_EXPIRED',
      {
        meter,
        trialEndsAt: subscription.trialEndsAt,
        plan: subscription.plan,
        action: 'choose_plan',
      }
    );
  }

  const limit = subscription.limits[meter];
  const used = usedFor(subscription.usage, meter);

  if (used >= limit) {
    const plan = planDefinition(subscription.plan);
    const noun = meterLabel(meter, limit);
    const over =
      meter === 'inspectionsPerMonth'
        ? `Your ${plan.name} plan includes ${limit.toLocaleString('en-US')} ${noun} and this company has already run ${used.toLocaleString('en-US')} this month.`
        : `Your ${plan.name} plan includes ${limit.toLocaleString('en-US')} ${noun} and this company already has ${used.toLocaleString('en-US')}.`;

    const alternative =
      meter === 'inspectionsPerMonth'
        ? 'It resets on the first of next month.'
        : `You can also remove ${meter === 'members' ? 'a member' : meter === 'sites' ? 'a site' : 'a panel'} you no longer need.`;

    throw new ApiError(402, `${over} ${upgradeSentence(plan, meter)} ${alternative}`, 'LIMIT_REACHED', {
      meter,
      used,
      limit,
      plan: plan.key,
      upgradeTo: suggestedUpgrade(plan.key, meter)?.key ?? null,
      action: 'choose_plan',
    });
  }
};
