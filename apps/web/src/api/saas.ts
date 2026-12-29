/**
 * The commercial layer: plans, usage, invoices, onboarding and invitations.
 *
 * Kept beside the main client so every call carries the same session token, and so a
 * refusal from the server keeps its message and its code: the plan limit screen needs
 * both to tell a person which limit they hit and what lifts it.
 */

import { getStoredToken } from './client';

const API_BASE = '/api/v1';

const authHeaders = (extra: Record<string, string> = {}): Record<string, string> => {
  const token = getStoredToken();
  return token ? { ...extra, Authorization: `Bearer ${token}` } : extra;
};

export interface LimitRefusal {
  code: string;
  message: string;
  meter?: string;
  limit?: number;
  used?: number;
  plan?: string;
  upgradeTo?: string | null;
}

export interface PlanLimits {
  sites: number;
  panels: number;
  members: number;
  inspectionsPerMonth: number;
}

export interface Plan {
  key: string;
  name: string;
  pricePerMonth: number | null;
  currency: string;
  limits: PlanLimits;
  summary: string;
  bestFor: string;
}

export interface Usage extends PlanLimits {
  pendingInvites: number;
}

export interface Subscription {
  plan: string;
  planName: string;
  status: 'TRIALING' | 'ACTIVE' | 'TRIAL_EXPIRED' | 'PAST_DUE' | 'CANCELED';
  trialEndsAt: string | null;
  trialDaysLeft: number | null;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  requestedPlan: string | null;
  limits: PlanLimits;
  usage: Usage;
}

export interface Invoice {
  id: string;
  number: string;
  plan: string;
  planName: string;
  periodStart: string;
  periodEnd: string;
  amount: number | null;
  currency: string;
  status: string;
  issuedAt: string;
  dueAt: string | null;
  paidAt: string | null;
  note: string | null;
}

export interface BillingSnapshot {
  subscription: Subscription;
  plans: Plan[];
  invoices: Invoice[];
  billing: {
    email: string | null;
    note: string | null;
    contact: string;
    method: string;
    howToActivate: string;
  };
}

export interface OnboardingStep {
  key: string;
  title: string;
  detail: string;
  done: boolean;
  count: number;
  href: string;
}

export interface Onboarding {
  completed: boolean;
  steps: OnboardingStep[];
  nextStep: string | null;
}

export interface InvitationPreview {
  email: string;
  role: string;
  companyName: string;
  state: 'PENDING' | 'EXPIRED' | 'ACCEPTED' | 'REVOKED';
  expiresAt: string | null;
  usable: boolean;
}

const readJson = async (res: Response) => res.json().catch(() => null);

/** One shape for every refusal, so a page can show the sentence and act on the code. */
export const refusalOf = (json: any, status: number): LimitRefusal => ({
  code: json?.code || `HTTP_${status}`,
  message: json?.error || `The request was refused (HTTP ${status}).`,
  meter: json?.details?.meter,
  limit: json?.details?.limit,
  used: json?.details?.used,
  plan: json?.details?.plan,
  upgradeTo: json?.details?.upgradeTo ?? null,
});

export const saasApi = {
  async getBilling(): Promise<BillingSnapshot> {
    const res = await fetch(`${API_BASE}/billing`, { headers: authHeaders() });
    const json = await readJson(res);
    if (!res.ok) throw new Error(json?.error || `Could not load the subscription (HTTP ${res.status})`);
    return json.data as BillingSnapshot;
  },

  async requestPlan(plan: string): Promise<{ ok: boolean; data?: any; error?: LimitRefusal }> {
    const res = await fetch(`${API_BASE}/billing/plan`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ plan }),
    });
    const json = await readJson(res);
    if (!res.ok) return { ok: false, error: refusalOf(json, res.status) };
    return { ok: true, data: json.data };
  },

  async requestInvoice(): Promise<{ ok: boolean; data?: any; error?: LimitRefusal }> {
    const res = await fetch(`${API_BASE}/billing/invoices`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: '{}',
    });
    const json = await readJson(res);
    if (!res.ok) return { ok: false, error: refusalOf(json, res.status) };
    return { ok: true, data: json.data };
  },

  async getOnboarding(): Promise<Onboarding> {
    const res = await fetch(`${API_BASE}/org/onboarding`, { headers: authHeaders() });
    const json = await readJson(res);
    if (!res.ok) throw new Error(json?.error || `Could not load the first steps (HTTP ${res.status})`);
    return json.data as Onboarding;
  },

  async previewInvitation(token: string): Promise<InvitationPreview> {
    const res = await fetch(`${API_BASE}/auth/invitation/${encodeURIComponent(token)}`);
    const json = await readJson(res);
    if (!res.ok) throw new Error(json?.error || `This invitation could not be opened (HTTP ${res.status})`);
    return json.data.invitation as InvitationPreview;
  },

  async acceptInvitation(
    token: string,
    name: string,
    password: string
  ): Promise<{ ok: boolean; token?: string; user?: any; error?: string; message?: string }> {
    const res = await fetch(`${API_BASE}/auth/invitation/${encodeURIComponent(token)}/accept`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, password }),
    });
    const json = await readJson(res);
    if (!res.ok) return { ok: false, error: json?.error || `Could not join (HTTP ${res.status})` };
    return { ok: true, token: json.data.token, user: json.data.user, message: json.message };
  },

  async resendInvitation(id: string): Promise<{ ok: boolean; inviteUrl?: string; error?: string }> {
    const res = await fetch(`${API_BASE}/org/invitations/${encodeURIComponent(id)}/resend`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: '{}',
    });
    const json = await readJson(res);
    if (!res.ok) return { ok: false, error: json?.error || `Could not resend (HTTP ${res.status})` };
    return { ok: true, inviteUrl: json.data.inviteUrl };
  },

  async withdrawInvitation(id: string): Promise<{ ok: boolean; error?: string }> {
    const res = await fetch(`${API_BASE}/org/invitations/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    if (!res.ok) {
      const json = await readJson(res);
      return { ok: false, error: json?.error || `Could not withdraw the invitation (HTTP ${res.status})` };
    }
    return { ok: true };
  },
};

/** Persist a session the same way the sign-in page does, so a full reload keeps it. */
export const storeSession = (user: any, token: string): void => {
  try {
    localStorage.setItem('solarmind_user', JSON.stringify(user));
    localStorage.setItem('solarmind_token', token);
  } catch {
    // Private windows can refuse storage; the caller can still navigate.
  }
};
