import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CreditCard, Check, RefreshCw, AlertTriangle, FileText, ArrowRight } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { BillingSnapshot, Plan, saasApi } from '../api/saas';
import { formatDate } from '../lib/format';

const copy = {
  en: {
    title: 'Subscription',
    subtitle: 'The plan this company is on, what it has used, and what it owes.',
    trial: 'Trial',
    daysLeft: 'days left in the trial',
    trialEnded: 'The trial has ended',
    trialEndedNote:
      'Everything you recorded is still here. Choose a plan and we switch it on, usually the same working day.',
    active: 'Active',
    currentPlan: 'Current plan',
    requested: 'Requested',
    request: 'Request this plan',
    requesting: 'Sending...',
    usage: 'Usage this month',
    sites: 'Sites',
    panels: 'Panels',
    members: 'Seats',
    inspections: 'Inspections',
    pending: 'pending invitations',
    of: 'of',
    invoices: 'Invoices',
    noInvoices: 'No invoice yet. Choosing a paid plan creates one.',
    number: 'Number',
    period: 'Period',
    amount: 'Amount',
    status: 'Status',
    quoted: 'quoted',
    payByTransfer: 'How payment works',
    contact: 'Contact',
    requestInvoice: 'Issue this month\u2019s invoice',
    onlyOwner: 'Only the company owner can change the plan.',
    trialNoInvoice: 'A trial is not invoiced.',
    unlimited: 'Included',
  },
  ar: {
    title: 'الاشتراك',
    subtitle: 'الخطة اللي الشركة عليها، واستهلاكها، والمطلوب منها.',
    trial: 'تجربة',
    daysLeft: 'يوم باقي في التجربة',
    trialEnded: 'التجربة خلصت',
    trialEndedNote: 'كل اللي سجلته موجود زي ما هو. اختار خطة ونفعّلها لك، غالباً في نفس يوم العمل.',
    active: 'مفعّلة',
    currentPlan: 'الخطة الحالية',
    requested: 'مطلوبة',
    request: 'اطلب الخطة دي',
    requesting: 'جاري الإرسال...',
    usage: 'الاستهلاك الشهر ده',
    sites: 'المواقع',
    panels: 'الألواح',
    members: 'المقاعد',
    inspections: 'الفحوصات',
    pending: 'دعوات معلّقة',
    of: 'من',
    invoices: 'الفواتير',
    noInvoices: 'مفيش فاتورة لسه. اختيار خطة مدفوعة بيعمل واحدة.',
    number: 'الرقم',
    period: 'الفترة',
    amount: 'المبلغ',
    status: 'الحالة',
    quoted: 'بعرض سعر',
    payByTransfer: 'الدفع إزاي',
    contact: 'التواصل',
    requestInvoice: 'اطلب فاتورة الشهر ده',
    onlyOwner: 'صاحب الشركة بس اللي يغير الخطة.',
    trialNoInvoice: 'التجربة مش بتتفوتر.',
    unlimited: 'متضمنة',
  },
};

const money = (amount: number | null, currency: string, quoted: string): string =>
  amount === null ? quoted : `${currency} ${amount.toLocaleString('en-US')}`;

export const SubscriptionPage: React.FC = () => {
  const { locale } = useLanguage();
  const { token } = useAuth();
  const text = copy[locale] || copy.en;

  const [snapshot, setSnapshot] = useState<BillingSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyPlan, setBusyPlan] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setSnapshot(await saasApi.getBilling());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load the subscription.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (token) load();
  }, [token, load]);

  const requestPlan = async (plan: Plan) => {
    setBusyPlan(plan.key);
    setNotice(null);
    setError(null);
    const result = await saasApi.requestPlan(plan.key);
    setBusyPlan(null);
    if (!result.ok) {
      setError(result.error?.message || 'The plan was not requested.');
      return;
    }
    setNotice(
      result.data?.invoice
        ? `Invoice ${result.data.invoice.number} is ready. Send it with the transfer receipt to ${result.data.activation.contact}.`
        : 'Request received. We will send the quote.'
    );
    await load();
  };

  const requestInvoice = async () => {
    setError(null);
    const result = await saasApi.requestInvoice();
    if (!result.ok) {
      setError(result.error?.message || 'The invoice was not created.');
      return;
    }
    setNotice(`Invoice ${result.data.invoice.number} issued.`);
    await load();
  };

  if (!token) {
    return (
      <div className="max-w-2xl mx-auto py-16 text-center text-slate-300">
        <p>Sign in to see this company&apos;s subscription.</p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[50vh] gap-3 text-solar-teal">
        <RefreshCw className="w-6 h-6 animate-spin" />
        <span className="font-semibold">Loading...</span>
      </div>
    );
  }

  if (!snapshot) {
    return (
      <div className="max-w-3xl mx-auto py-12">
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-6 text-red-200">
          {error || 'Could not load the subscription.'}
        </div>
      </div>
    );
  }

  const { subscription, plans, invoices, billing } = snapshot;
  const meters: Array<{ key: keyof typeof text; value: number; limit: number }> = [
    { key: 'sites', value: subscription.usage.sites, limit: subscription.limits.sites },
    { key: 'panels', value: subscription.usage.panels, limit: subscription.limits.panels },
    {
      key: 'members',
      value: subscription.usage.members + subscription.usage.pendingInvites,
      limit: subscription.limits.members,
    },
    {
      key: 'inspections',
      value: subscription.usage.inspectionsPerMonth,
      limit: subscription.limits.inspectionsPerMonth,
    },
  ];

  return (
    <div className="max-w-6xl mx-auto py-8 space-y-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <CreditCard className="w-6 h-6 text-solar-teal" />
            {text.title}
          </h1>
          <p className="text-slate-400 mt-1">{text.subtitle}</p>
        </div>
        <div className="rounded-xl border border-slate-700/60 bg-slate-900/60 px-5 py-3">
          <div className="text-xs uppercase tracking-wide text-slate-400">{text.currentPlan}</div>
          <div className="text-lg font-semibold text-white">{subscription.planName}</div>
          <div className="text-sm text-slate-300">
            {subscription.status === 'TRIALING' && subscription.trialDaysLeft !== null
              ? `${subscription.trialDaysLeft} ${text.daysLeft}`
              : subscription.status === 'TRIAL_EXPIRED'
                ? text.trialEnded
                : subscription.status === 'ACTIVE'
                  ? text.active
                  : subscription.status}
          </div>
        </div>
      </header>

      {subscription.status === 'TRIAL_EXPIRED' && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-5 text-amber-100 flex gap-3">
          <AlertTriangle className="w-5 h-5 shrink-0" />
          <div>
            <div className="font-semibold">{text.trialEnded}</div>
            <div className="text-sm mt-1">{text.trialEndedNote}</div>
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-red-200">{error}</div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-emerald-100">
          {notice}
        </div>
      )}

      <section className="rounded-xl border border-slate-700/60 bg-slate-900/60 p-6">
        <h2 className="text-lg font-semibold text-white mb-4">{text.usage}</h2>
        <div className="grid gap-5 sm:grid-cols-2">
          {meters.map(meter => {
            const percent = meter.limit > 0 ? Math.min(100, (meter.value / meter.limit) * 100) : 0;
            const atLimit = meter.value >= meter.limit;
            return (
              <div key={meter.key}>
                <div className="flex items-baseline justify-between text-sm">
                  <span className="text-slate-300">{text[meter.key] as string}</span>
                  <span className={atLimit ? 'text-amber-300 font-semibold' : 'text-slate-400'}>
                    {meter.value.toLocaleString('en-US')} {text.of} {meter.limit.toLocaleString('en-US')}
                  </span>
                </div>
                <div className="mt-2 h-2 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full ${atLimit ? 'bg-amber-400' : 'bg-solar-teal'}`}
                    style={{ width: `${percent}%` }}
                  />
                </div>
                {meter.key === 'members' && subscription.usage.pendingInvites > 0 && (
                  <div className="text-xs text-slate-500 mt-1">
                    {subscription.usage.pendingInvites} {text.pending}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-3">
        {plans
          .filter(plan => plan.key !== 'TRIAL')
          .map(plan => {
            const current = subscription.plan === plan.key;
            const requested = subscription.requestedPlan === plan.key;
            return (
              <div
                key={plan.key}
                className={`rounded-xl border p-5 flex flex-col ${
                  current
                    ? 'border-solar-teal bg-solar-teal/10'
                    : 'border-slate-700/60 bg-slate-900/60'
                }`}
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold text-white">{plan.name}</h3>
                  {current && <Check className="w-5 h-5 text-solar-teal" />}
                </div>
                <div className="mt-2 text-2xl font-bold text-white">
                  {money(plan.pricePerMonth, plan.currency, text.quoted)}
                  {plan.pricePerMonth !== null && (
                    <span className="text-sm font-normal text-slate-400"> /month</span>
                  )}
                </div>
                <p className="text-sm text-slate-400 mt-2">{plan.summary}</p>
                <ul className="text-sm text-slate-300 mt-4 space-y-1">
                  <li>
                    {plan.limits.sites.toLocaleString('en-US')} {text.sites}
                  </li>
                  <li>
                    {plan.limits.panels.toLocaleString('en-US')} {text.panels}
                  </li>
                  <li>
                    {plan.limits.members.toLocaleString('en-US')} {text.members}
                  </li>
                  <li>
                    {plan.limits.inspectionsPerMonth.toLocaleString('en-US')} {text.inspections}
                  </li>
                </ul>
                <button
                  type="button"
                  disabled={current || requested || busyPlan !== null}
                  onClick={() => requestPlan(plan)}
                  className="mt-5 inline-flex items-center justify-center gap-2 rounded-lg bg-solar-teal px-4 py-2 text-sm font-semibold text-slate-950 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {requested ? text.requested : busyPlan === plan.key ? text.requesting : text.request}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            );
          })}
      </section>

      <section className="rounded-xl border border-slate-700/60 bg-slate-900/60 p-6">
        <h2 className="text-lg font-semibold text-white mb-2">{text.payByTransfer}</h2>
        <p className="text-sm text-slate-300">{billing.howToActivate}</p>
        <p className="text-sm text-slate-300 mt-2">
          {text.contact}:{' '}
          <a className="text-solar-teal underline" href={`mailto:${billing.contact}`}>
            {billing.contact}
          </a>
        </p>
        {subscription.plan !== 'TRIAL' && (
          <button
            type="button"
            onClick={requestInvoice}
            className="mt-4 inline-flex items-center gap-2 rounded-lg border border-slate-600 px-4 py-2 text-sm font-semibold text-slate-200 hover:border-solar-teal"
          >
            <FileText className="w-4 h-4" />
            {text.requestInvoice}
          </button>
        )}
      </section>

      <section className="rounded-xl border border-slate-700/60 bg-slate-900/60 p-6">
        <h2 className="text-lg font-semibold text-white mb-4">{text.invoices}</h2>
        {invoices.length === 0 ? (
          <p className="text-sm text-slate-400">{text.noInvoices}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-slate-400">
                  <th className="py-2 pr-4 font-medium">{text.number}</th>
                  <th className="py-2 pr-4 font-medium">{text.period}</th>
                  <th className="py-2 pr-4 font-medium">{text.amount}</th>
                  <th className="py-2 font-medium">{text.status}</th>
                </tr>
              </thead>
              <tbody className="text-slate-200">
                {invoices.map(invoice => (
                  <tr key={invoice.id} className="border-t border-slate-800">
                    <td className="py-2 pr-4 font-mono text-xs">{invoice.number}</td>
                    <td className="py-2 pr-4">
                      {formatDate(invoice.periodStart)} — {formatDate(invoice.periodEnd)}
                    </td>
                    <td className="py-2 pr-4">
                      {money(invoice.amount, invoice.currency, text.quoted)}
                    </td>
                    <td className="py-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                          invoice.status === 'PAID'
                            ? 'bg-emerald-500/20 text-emerald-200'
                            : 'bg-amber-500/20 text-amber-200'
                        }`}
                      >
                        {invoice.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <p className="text-xs text-slate-500">
        <Link to="/team" className="underline">
          {locale === 'ar' ? 'إدارة الفريق' : 'Manage the team'}
        </Link>
      </p>
    </div>
  );
};
