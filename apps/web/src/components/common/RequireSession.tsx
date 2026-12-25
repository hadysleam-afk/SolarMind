import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Lock, RefreshCw, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { DemoSessionBanner } from './DemoSessionBanner';

/**
 * Guards the pages that show account data.
 *
 * The API refuses these routes without a token, so the app asks for a sign-in
 * instead of filling the screen with simulated numbers. A token the API no longer
 * accepts (expired or revoked) is cleared here, so the next sign-in is clean.
 */
export const RequireSession: React.FC<{
  children: React.ReactNode;
  /** Pages that render from sample data may be opened by a visitor without an account. */
  allowDemo?: boolean;
}> = ({ children, allowDemo = false }) => {
  const { token, logout, isDemo } = useAuth();
  const { t } = useLanguage();
  const [state, setState] = useState<'checking' | 'ready' | 'signedOut'>(
    token ? 'checking' : 'signedOut'
  );
  const [expired, setExpired] = useState(false);

  useEffect(() => {
    if (!token) {
      setState('signedOut');
      return;
    }

    let cancelled = false;
    setState('checking');

    fetch('/api/v1/auth/me', { headers: { Authorization: `Bearer ${token}` } })
      .then(res => {
        if (cancelled) return;
        if (res.status === 401) {
          setExpired(true);
          logout();
          setState('signedOut');
          return;
        }
        // Any other answer means the API is reachable; from here the page handles
        // its own loading and error states.
        setState('ready');
      })
      .catch(() => {
        // API unreachable: let the page render with its own offline handling.
        if (!cancelled) setState('ready');
      });

    return () => {
      cancelled = true;
    };
    // A one-shot check per token; logout is intentionally not a dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  // A visitor without an account sees the sample-data pages, clearly marked and read-only.
  if (isDemo && allowDemo) {
    return (
      <div className="space-y-4">
        <DemoSessionBanner />
        {children}
      </div>
    );
  }

  if (state === 'ready') {
    return <>{children}</>;
  }

  if (state === 'checking') {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <div className="flex items-center gap-3 text-solar-teal">
          <RefreshCw className="w-6 h-6 animate-spin" />
          <span className="font-semibold">{t('sessionChecking')}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-center min-h-[60vh]">
      <div className="glass-panel rounded-2xl p-8 border border-solar-navy-border max-w-lg text-center space-y-4">
        <div className="mx-auto w-12 h-12 rounded-2xl bg-solar-teal/15 border border-solar-teal/30 flex items-center justify-center">
          <Lock className="w-6 h-6 text-solar-teal" />
        </div>
        <h2 className="text-xl font-extrabold text-white">{t('sessionRequiredTitle')}</h2>
        <p className="text-sm text-slate-300 leading-relaxed">{t('sessionRequiredBody')}</p>
        {expired && <p className="text-xs text-solar-amber font-semibold">{t('sessionExpired')}</p>}
        <Link
          to="/settings"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-solar-teal hover:bg-solar-teal-hover text-white text-sm font-bold shadow-glow transition-all"
        >
          <ShieldCheck className="w-4 h-4" />
          <span>{t('signInHere')}</span>
        </Link>
      </div>
    </div>
  );
};
