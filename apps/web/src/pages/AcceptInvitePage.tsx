import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { UserPlus, RefreshCw, AlertTriangle } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { InvitationPreview, saasApi, storeSession } from '../api/saas';

const copy = {
  en: {
    joined: 'You have been invited to join',
    as: 'as',
    name: 'Your name',
    password: 'Choose a password',
    passwordHint: 'At least 10 characters. This is the password you will sign in with from now on.',
    accept: 'Join the company',
    working: 'Joining...',
    loading: 'Opening the invitation...',
    expired: 'This link has expired',
    used: 'This link has already been used',
    revoked: 'This link was withdrawn',
    ask: 'Ask the person who invited you to send a new one.',
    passwordShort: 'The password must be at least 10 characters.',
  },
  ar: {
    joined: 'تمت دعوتك للانضمام إلى',
    as: 'بصفة',
    name: 'اسمك',
    password: 'اختار كلمة سر',
    passwordHint: '١٠ حروف على الأقل. دي كلمة السر اللي هتدخل بيها من دلوقتي.',
    accept: 'انضم للشركة',
    working: 'بنجهز حسابك...',
    loading: 'بنفتح الدعوة...',
    expired: 'اللينك ده انتهت صلاحيته',
    used: 'اللينك ده اتستخدم قبل كده',
    revoked: 'اللينك ده اتلغى',
    ask: 'اطلب من اللي بعتلك الدعوة يبعتلك واحد جديد.',
    passwordShort: 'كلمة السر لازم ١٠ حروف على الأقل.',
  },
};

export const AcceptInvitePage: React.FC = () => {
  const { token } = useParams<{ token: string }>();
  const { locale } = useLanguage();
  const text = copy[locale] || copy.en;

  const [invitation, setInvitation] = useState<InvitationPreview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      if (!token) return;
      try {
        const preview = await saasApi.previewInvitation(token);
        if (!cancelled) setInvitation(preview);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'This invitation could not be opened.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    run();
    return () => {
      cancelled = true;
    };
  }, [token]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!token) return;
    if (password.length < 10) {
      setError(text.passwordShort);
      return;
    }
    setBusy(true);
    setError(null);
    const result = await saasApi.acceptInvitation(token, name.trim(), password);
    if (!result.ok || !result.token) {
      setBusy(false);
      setError(result.error || 'Could not join.');
      return;
    }
    storeSession(result.user, result.token);
    // A full navigation, so the app boots with the new session in place.
    window.location.assign('/welcome');
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh] gap-3 text-solar-teal">
        <RefreshCw className="w-6 h-6 animate-spin" />
        <span className="font-semibold">{text.loading}</span>
      </div>
    );
  }

  if (!invitation) {
    return (
      <div className="max-w-xl mx-auto py-16">
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-6 text-red-200">
          {error || 'This invitation could not be opened.'}
        </div>
      </div>
    );
  }

  if (!invitation.usable) {
    const label =
      invitation.state === 'EXPIRED'
        ? text.expired
        : invitation.state === 'ACCEPTED'
          ? text.used
          : text.revoked;
    return (
      <div className="max-w-xl mx-auto py-16">
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-6 text-amber-100 flex gap-3">
          <AlertTriangle className="w-5 h-5 shrink-0" />
          <div>
            <div className="font-semibold">{label}</div>
            <div className="text-sm mt-1">{text.ask}</div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-xl mx-auto py-14">
      <div className="rounded-xl border border-slate-700/60 bg-slate-900/60 p-8">
        <div className="flex items-center gap-3 text-solar-teal">
          <UserPlus className="w-6 h-6" />
          <span className="text-sm font-semibold uppercase tracking-wide">{text.joined}</span>
        </div>
        <h1 className="text-2xl font-bold text-white mt-2">{invitation.companyName}</h1>
        <p className="text-slate-400 mt-1">
          {text.as} <span className="text-slate-200 font-semibold">{invitation.role.toLowerCase()}</span> ·{' '}
          {invitation.email}
        </p>

        <form onSubmit={submit} className="mt-6 space-y-4">
          <label className="block">
            <span className="text-sm text-slate-300">{text.name}</span>
            <input
              type="text"
              value={name}
              onChange={event => setName(event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
              autoComplete="name"
            />
          </label>
          <label className="block">
            <span className="text-sm text-slate-300">{text.password}</span>
            <input
              type="password"
              value={password}
              onChange={event => setPassword(event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
              autoComplete="new-password"
              minLength={10}
              required
            />
            <span className="text-xs text-slate-500">{text.passwordHint}</span>
          </label>

          {error && <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-200">{error}</div>}

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-lg bg-solar-teal px-4 py-2 font-semibold text-slate-950 disabled:opacity-60"
          >
            {busy ? text.working : text.accept}
          </button>
        </form>
      </div>
    </div>
  );
};
