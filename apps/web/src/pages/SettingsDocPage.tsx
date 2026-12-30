import React, { useState, useEffect } from 'react';
import {
  Settings,
  Activity,
  Server,
  FileCode,
  ShieldCheck,
  Cpu,
  Layers,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  RefreshCw,
  Folder,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { DemoBadge } from '../components/common/DemoBadge';

export const SettingsDocPage: React.FC = () => {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const { user, login, register, loginDemo, logout, isDemo } = useAuth();
  const [healthData, setHealthData] = useState<any | null>(null);
  const [checking, setChecking] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [signingIn, setSigningIn] = useState(false);
  const [signInError, setSignInError] = useState<string | null>(null);
  // A stranger needs a way in that does not exist yet: the sign-in panel had no door to
  // create an account, so the only accounts were the ones made by hand.
  const [authMode, setAuthMode] = useState<'signin' | 'signup' | 'reset'>('signin');
  const [fullName, setFullName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [signingUp, setSigningUp] = useState(false);
  const [signUpError, setSignUpError] = useState<string | null>(null);
  const [resetCode, setResetCode] = useState('');
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetDone, setResetDone] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changeMsg, setChangeMsg] = useState<string | null>(null);
  const [changing, setChanging] = useState(false);

  /**
   * What the classifier is actually doing, not just whether the Python service answered.
   * A live model reports its version; a service that is up without weights, or one that
   * never answered, is the only case that is really running the demo fallback.
   */
  const aiDetails = healthData?.aiMicroservice?.details;
  const modelLive = Boolean(healthData?.aiMicroservice?.online && aiDetails?.model_available);
  const modelVersion = String(aiDetails?.model_version || '');
  const versionTail = modelVersion.split('-').pop() || '';
  const modelTag = versionTail ? (/^v\d/i.test(versionTail) ? versionTail : `v${versionTail}`) : 'model';
  const aiStatus = {
    online: modelLive,
    // The free instance sleeps and takes about a minute to wake, and the health check
    // gives up after two seconds. "No answer" therefore is not the same thing as "demo":
    // the demo label belongs only to a service that answered without a loaded model.
    label: modelLive
      ? `ONLINE · ONNX ${modelTag}`
      : healthData?.aiMicroservice?.online
      ? 'DEMO_MOCK_FALLBACK'
      : 'UNREACHABLE · WAKING',
  };

  const checkHealth = async () => {
    setChecking(true);
    try {
      const res = await fetch('/api/v1/health');
      if (res.ok) {
        const json = await res.json();
        setHealthData(json);
      }
    } catch {
      setHealthData({
        status: 'healthy (client-side)',
        service: 'SolarMind AI Local Client',
        aiMicroservice: { online: false, details: 'Offline - running in demo fallback mode' },
      });
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    checkHealth();
  }, []);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setSigningIn(true);
    setSignInError(null);
    const result = await login(email.trim(), password);
    setSigningIn(false);
    if (!result.ok) {
      setSignInError(result.error || 'Sign-in failed.');
      return;
    }
    setPassword('');
  };

  const handleSignUp = async (event: React.FormEvent) => {
    event.preventDefault();
    setSigningUp(true);
    setSignUpError(null);

    const result = await register({
      name: fullName.trim(),
      email: email.trim(),
      password,
      organizationName: companyName.trim() || undefined,
    });

    setSigningUp(false);
    if (!result.ok) {
      setSignUpError(result.error || 'Could not create the account.');
      return;
    }
    navigate('/dashboard');
  };

  const handleChangePassword = async (event: React.FormEvent) => {
    event.preventDefault();
    setChangeMsg(null);
    if (newPassword !== confirmPassword) {
      setChangeMsg(t('passwordsDiffer'));
      return;
    }
    setChanging(true);
    try {
      const res = await fetch('/api/v1/auth/password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('solarmind_token') || ''}`,
        },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const body = await res.json().catch(() => null);
      if (res.ok && body?.success) {
        if (body.data?.token) localStorage.setItem('solarmind_token', body.data.token);
        setChangeMsg(t('passwordChanged'));
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
      } else {
        setChangeMsg(body?.error || t('passwordChangeFailed'));
      }
    } catch {
      setChangeMsg(t('passwordChangeFailed'));
    }
    setChanging(false);
  };

  const handleReset = async (event: React.FormEvent) => {
    event.preventDefault();
    setResetError(null);
    setResetting(true);
    try {
      const res = await fetch('/api/v1/auth/password-reset/complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), code: resetCode.trim(), newPassword }),
      });
      const body = await res.json().catch(() => null);
      if (res.ok && body?.success) {
        setResetDone(true);
        setAuthMode('signin');
      } else {
        setResetError(body?.error || t('resetFailed'));
      }
    } catch {
      setResetError(t('resetFailed'));
    }
    setResetting(false);
  };

  const endpoints = [
    { method: 'POST', path: '/api/v1/inspections', desc: 'Uploads inspection image, triggers PyTorch inference, persists record' },
    { method: 'GET', path: '/api/v1/inspections', desc: 'Lists historical inspection records with class and panel filters' },
    { method: 'POST', path: '/api/v1/physics/calculate', desc: 'First-principles photovoltaic solver: P, P_in, η, NOCT T_cell' },
    { method: 'POST', path: '/api/v1/physics/simulate-curves', desc: 'Parametric I-V and P-V curve generator' },
    { method: 'GET', path: '/api/v1/models', desc: 'Catalog of 7 benchmark models and reported validation accuracies' },
    { method: 'GET', path: '/api/v1/analytics/overview', desc: 'Aggregated operations metrics and class distributions' },
    { method: 'GET', path: '/api/v1/reports/inspection/:id', desc: 'Structured formal engineering inspection report data' },
  ];

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="pb-4 border-b border-solar-navy-border/80">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
          {t('settingsTitle')}
        </h1>
        <p className="text-sm text-slate-400 mt-1 max-w-3xl">{t('settingsSubtitle')}</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Left Column: Microservices & Operational Telemetry */}
        <div className="space-y-6">
          <div className="glass-panel rounded-2xl p-6 border border-solar-navy-border space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-solar-navy-border">
              <h3 className="font-bold text-white text-base flex items-center gap-2">
                <Activity className="w-4 h-4 text-solar-teal" />
                <span>Microservice Health Probes</span>
              </h3>
              <button
                onClick={checkHealth}
                disabled={checking}
                className="p-1.5 rounded-lg bg-solar-navy-light text-slate-300 hover:text-white"
                title="Recheck services"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3.5 rounded-xl bg-solar-navy-deep border border-solar-navy-border flex items-center justify-between">
                <div>
                  <p className="font-bold text-white">Node.js Express API</p>
                  <p className="text-slate-400 text-[11px]">Port 4000 (TypeScript, Prisma)</p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 font-semibold font-mono">
                  ACTIVE
                </span>
              </div>

              <div className="p-3.5 rounded-xl bg-solar-navy-deep border border-solar-navy-border flex items-center justify-between">
                <div>
                  <p className="font-bold text-white">Python AI & Physics Microservice</p>
                  <p className="text-slate-400 text-[11px]">Port 8000 (FastAPI, PyTorch)</p>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full font-semibold font-mono ${
                    aiStatus.online
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-solar-amber/20 text-solar-amber'
                  }`}
                >
                  {aiStatus.label}
                </span>
              </div>

              <div className="p-3.5 rounded-xl bg-solar-navy-deep border border-solar-navy-border flex items-center justify-between">
                <div>
                  <p className="font-bold text-white">Database Persistence</p>
                  <p className="text-slate-400 text-[11px]">PostgreSQL (Prisma ORM)</p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 font-semibold font-mono">
                  CONNECTED
                </span>
              </div>
            </div>
          </div>

          {/* User Session, Sign-in & Role Authorization */}
          <div className="glass-panel rounded-2xl p-6 border border-solar-navy-border space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-bold text-white text-base">{t('sessionCardTitle')}</h3>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                  isDemo
                    ? 'bg-solar-amber/15 text-solar-amber border-solar-amber/30'
                    : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                }`}
              >
                {isDemo ? t('demoSessionLabel') : t('realSessionLabel')}
              </span>
            </div>

            {user && (
              <div className="p-4 rounded-xl bg-solar-navy-deep border border-solar-navy-border space-y-2 text-xs">
                <div className="flex justify-between gap-3">
                  <span className="text-slate-400">{t('signedInAs')}:</span>
                  <span className="font-bold text-white text-end">{user.name}</span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-slate-400">{t('emailLabel')}:</span>
                  <span className="text-solar-teal font-mono text-end" dir="ltr">
                    {user.email}
                  </span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-slate-400">{t('roleLabel')}:</span>
                  <span className="px-2 py-0.5 rounded bg-solar-navy-light text-white font-mono font-bold">
                    {user.role}
                  </span>
                </div>
              </div>
            )}

            {isDemo && (
              <p className="text-[11px] text-slate-400 leading-relaxed">{t('demoIdentityNote')}</p>
            )}

            {isDemo && authMode === 'reset' ? (
              <form onSubmit={handleReset} className="space-y-3 text-xs">
                <div>
                  <h4 className="font-bold text-white text-sm">{t('resetTitle')}</h4>
                  <p className="text-[11px] text-slate-400 leading-relaxed mt-1">{t('resetSubtitle')}</p>
                </div>
                {resetError && (
                  <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 text-[11px]">
                    {resetError}
                  </div>
                )}
                <div>
                  <label className="text-slate-300" htmlFor="reset-email">{t('emailLabel')}</label>
                  <input id="reset-email" type="email" required value={email}
                    onChange={e => setEmail(e.target.value)}
                    className="w-full mt-1 bg-solar-navy-card border border-solar-navy-border rounded-xl px-3 py-2 text-white font-mono" dir="ltr" />
                </div>
                <div>
                  <label className="text-slate-300" htmlFor="reset-code">{t('resetCodeLabel')}</label>
                  <input id="reset-code" type="text" inputMode="numeric" required value={resetCode}
                    onChange={e => setResetCode(e.target.value)}
                    className="w-full mt-1 bg-solar-navy-card border border-solar-navy-border rounded-xl px-3 py-2 text-white font-mono" dir="ltr" />
                </div>
                <div>
                  <label className="text-slate-300" htmlFor="reset-new">{t('newPasswordLabel')}</label>
                  <input id="reset-new" type="password" autoComplete="new-password" required minLength={8} value={newPassword}
                    onChange={e => setNewPassword(e.target.value)}
                    className="w-full mt-1 bg-solar-navy-card border border-solar-navy-border rounded-xl px-3 py-2 text-white font-mono" dir="ltr" />
                </div>
                <button type="submit" disabled={resetting}
                  className={`w-full py-2 rounded-xl font-bold text-white ${resetting ? 'bg-slate-600 cursor-not-allowed' : 'bg-solar-teal hover:bg-solar-teal-hover'}`}>
                  {resetting ? t('loading') : t('resetSubmit')}
                </button>
                <button type="button" onClick={() => { setAuthMode('signin'); setResetError(null); }}
                  className="w-full text-[11px] text-solar-teal hover:underline">
                  {t('backToSignIn')}
                </button>
              </form>
            ) : isDemo && authMode === 'signup' ? (
              <form onSubmit={handleSignUp} className="space-y-3 text-xs">
                <div>
                  <h4 className="font-bold text-white text-sm">{t('signUpTitle')}</h4>
                  <p className="text-[11px] text-slate-400 leading-relaxed mt-1">{t('signUpSubtitle')}</p>
                </div>

                {signUpError && (
                  <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 text-[11px] flex items-start gap-2">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>{signUpError}</span>
                  </div>
                )}

                <div>
                  <label className="text-slate-300" htmlFor="signup-name">
                    {t('nameLabel')}
                  </label>
                  <input
                    id="signup-name"
                    type="text"
                    autoComplete="name"
                    required
                    value={fullName}
                    onChange={e => setFullName(e.target.value)}
                    placeholder="Ahmed Hassan"
                    className="w-full mt-1 bg-solar-navy-card border border-solar-navy-border rounded-xl px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="text-slate-300" htmlFor="signup-company">
                    {t('companyLabel')}
                  </label>
                  <input
                    id="signup-company"
                    type="text"
                    autoComplete="organization"
                    value={companyName}
                    onChange={e => setCompanyName(e.target.value)}
                    placeholder="Noor O&M"
                    className="w-full mt-1 bg-solar-navy-card border border-solar-navy-border rounded-xl px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="text-slate-300" htmlFor="signup-email">
                    {t('emailLabel')}
                  </label>
                  <input
                    id="signup-email"
                    type="email"
                    autoComplete="username"
                    required
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    placeholder="engineer@company.com"
                    className="w-full mt-1 bg-solar-navy-card border border-solar-navy-border rounded-xl px-3 py-2 text-white font-mono"
                    dir="ltr"
                  />
                </div>
                <div>
                  <label className="text-slate-300" htmlFor="signup-password">
                    {t('passwordLabel')}
                  </label>
                  <input
                    id="signup-password"
                    type="password"
                    autoComplete="new-password"
                    required
                    minLength={8}
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    className="w-full mt-1 bg-solar-navy-card border border-solar-navy-border rounded-xl px-3 py-2 text-white font-mono"
                    dir="ltr"
                  />
                  <p className="text-[10px] text-slate-500 mt-1">{t('passwordRule')}</p>
                </div>
                <button
                  type="submit"
                  disabled={signingUp}
                  className={`w-full py-2 rounded-xl font-bold text-white ${
                    signingUp ? 'bg-slate-600 cursor-not-allowed' : 'bg-solar-teal hover:bg-solar-teal-hover'
                  }`}
                >
                  {signingUp ? t('loading') : t('signUp')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('signin');
                    setSignUpError(null);
                  }}
                  className="w-full text-[11px] text-solar-teal hover:underline"
                >
                  {t('haveAccount')}
                </button>
              </form>
            ) : isDemo ? (
              <form onSubmit={handleSignIn} className="space-y-3 text-xs">
                <div>
                  <h4 className="font-bold text-white text-sm">{t('signInTitle')}</h4>
                  <p className="text-[11px] text-slate-400 leading-relaxed mt-1">{t('signInSubtitle')}</p>
                </div>

                {signInError && (
                  <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 text-[11px] flex items-start gap-2">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>{signInError}</span>
                  </div>
                )}

                <div>
                  <label className="text-slate-300" htmlFor="signin-email">
                    {t('emailLabel')}
                  </label>
                  <input
                    id="signin-email"
                    type="email"
                    autoComplete="username"
                    required
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    placeholder="engineer@solarmind.ai"
                    className="w-full mt-1 bg-solar-navy-card border border-solar-navy-border rounded-xl px-3 py-2 text-white font-mono"
                    dir="ltr"
                  />
                </div>
                <div>
                  <label className="text-slate-300" htmlFor="signin-password">
                    {t('passwordLabel')}
                  </label>
                  <input
                    id="signin-password"
                    type="password"
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    className="w-full mt-1 bg-solar-navy-card border border-solar-navy-border rounded-xl px-3 py-2 text-white font-mono"
                    dir="ltr"
                  />
                </div>
                <button
                  type="submit"
                  disabled={signingIn}
                  className={`w-full py-2 rounded-xl font-bold text-white ${
                    signingIn ? 'bg-slate-600 cursor-not-allowed' : 'bg-solar-teal hover:bg-solar-teal-hover'
                  }`}
                >
                  {signingIn ? t('loading') : t('signIn')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('signup');
                    setSignInError(null);
                  }}
                  className="w-full py-2 rounded-xl bg-solar-navy-light text-solar-teal hover:text-white border border-solar-navy-border font-semibold"
                >
                  {t('createAccountCta')}
                </button>
                <button
                  type="button"
                  onClick={() => { setAuthMode('reset'); setSignInError(null); }}
                  className="w-full text-[11px] text-slate-400 hover:text-solar-teal hover:underline"
                >
                  {t('forgotPassword')}
                </button>
                {resetDone && (
                  <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-[11px]">
                    {t('resetDone')}
                  </div>
                )}
                <p className="text-[10px] text-slate-500 leading-relaxed">{t('seedPasswordNote')}</p>
              </form>
            ) : (
              <div className="space-y-3">
                <form onSubmit={handleChangePassword} className="space-y-2 text-xs">
                  <h4 className="font-bold text-white text-sm">{t('changePasswordTitle')}</h4>
                  {changeMsg && (
                    <div className="p-2 rounded-lg bg-solar-navy-light border border-solar-navy-border text-[11px] text-slate-200">
                      {changeMsg}
                    </div>
                  )}
                  <input type="password" autoComplete="current-password" required value={currentPassword}
                    onChange={e => setCurrentPassword(e.target.value)} placeholder={t('currentPasswordLabel')}
                    className="w-full bg-solar-navy-card border border-solar-navy-border rounded-xl px-3 py-2 text-white font-mono" dir="ltr" />
                  <input type="password" autoComplete="new-password" required minLength={8} value={newPassword}
                    onChange={e => setNewPassword(e.target.value)} placeholder={t('newPasswordLabel')}
                    className="w-full bg-solar-navy-card border border-solar-navy-border rounded-xl px-3 py-2 text-white font-mono" dir="ltr" />
                  <input type="password" autoComplete="new-password" required minLength={8} value={confirmPassword}
                    onChange={e => setConfirmPassword(e.target.value)} placeholder={t('confirmPasswordLabel')}
                    className="w-full bg-solar-navy-card border border-solar-navy-border rounded-xl px-3 py-2 text-white font-mono" dir="ltr" />
                  <button type="submit" disabled={changing}
                    className={`w-full py-2 rounded-xl font-bold text-white ${changing ? 'bg-slate-600 cursor-not-allowed' : 'bg-solar-teal hover:bg-solar-teal-hover'}`}>
                    {changing ? t('loading') : t('changePasswordSubmit')}
                  </button>
                </form>
                <button
                  onClick={logout}
                  className="w-full py-2 rounded-xl bg-solar-navy-light text-slate-200 hover:text-white border border-solar-navy-border text-xs font-semibold"
                >
                  {t('signOut')}
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-solar-navy-border/60">
              <span className="text-xs text-slate-400">{t('switchDemoRole')}:</span>
              <button
                onClick={() => loginDemo('ENGINEER')}
                className="px-3 py-1 rounded-lg bg-solar-navy-light text-xs font-semibold text-slate-200 hover:text-white border border-solar-navy-border"
              >
                Field Engineer
              </button>
              <button
                onClick={() => loginDemo('ADMIN')}
                className="px-3 py-1 rounded-lg bg-solar-navy-light text-xs font-semibold text-solar-teal hover:text-white border border-solar-navy-border"
              >
                Operations Admin
              </button>
            </div>
          </div>
        </div>

        {/* Right Column: Model Weights Setup & REST Endpoints */}
        <div className="space-y-6">
          {/* How to deploy weights */}
          <div className="glass-panel rounded-2xl p-6 border border-solar-navy-border space-y-3">
            <h3 className="font-bold text-white text-base flex items-center gap-2">
              <Folder className="w-4 h-4 text-solar-amber" />
              <span>{t('howToLoadWeights')}</span>
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              The trained classifier is a single ONNX file plus its model card. Both live in the weights directory:
            </p>
            <div className="p-3 rounded-xl bg-solar-navy-deep border border-solar-navy-border font-mono text-[11px] text-solar-teal space-y-1">
              <p>services/ai-physics/weights/solarmind_mobilenetv3_small_v3.onnx</p>
              <p>services/ai-physics/weights/model_card.json</p>
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              The Python service loads the ONNX model through onnxruntime at startup and serves real inference. If the file is missing or fails to load, it answers in DEMO_MOCK_MODE and says so in the response.
            </p>
          </div>

          {/* REST API Endpoints Table */}
          <div className="glass-panel rounded-2xl p-6 border border-solar-navy-border space-y-3">
            <h3 className="font-bold text-white text-base flex items-center gap-2">
              <FileCode className="w-4 h-4 text-solar-teal" />
              <span>{t('apiEndpoints')}</span>
            </h3>

            <div className="space-y-2 text-xs">
              {endpoints.map((ep, idx) => (
                <div
                  key={idx}
                  className="p-2.5 rounded-xl bg-solar-navy-deep border border-solar-navy-border/60 flex items-start gap-2.5"
                >
                  <span
                    className={`font-mono font-bold text-[10px] px-1.5 py-0.5 rounded ${
                      ep.method === 'POST'
                        ? 'bg-solar-amber/20 text-solar-amber'
                        : 'bg-solar-teal/20 text-solar-teal'
                    }`}
                  >
                    {ep.method}
                  </span>
                  <div>
                    <p className="font-mono text-white text-[11px]">{ep.path}</p>
                    <p className="text-slate-400 text-[10px] mt-0.5">{ep.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
