import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, Circle, ArrowRight, RefreshCw } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { Onboarding, saasApi } from '../api/saas';

const copy = {
  en: {
    title: 'Three steps and your first report',
    subtitle:
      'A company works from its sites. Each step takes a couple of minutes, and the third one gives you a report you can send to a client.',
    step: 'Step',
    of: 'of',
    open: 'Open',
    done: 'Done',
    skip: 'Go to the dashboard',
    loading: 'Loading your company...',
    failed: 'Could not load your company.',
  },
  ar: {
    title: 'ثلاث خطوات وأول تقرير',
    subtitle:
      'الشغل كله مبني على المواقع. كل خطوة بتاخد دقيقتين، والتالتة بتطلعلك تقرير تقدر تبعته لعميل.',
    step: 'خطوة',
    of: 'من',
    open: 'افتح',
    done: 'تم',
    skip: 'روح للوحة التحكم',
    loading: 'بنجهز شركتك...',
    failed: 'مش قادرين نجيب بيانات الشركة.',
  },
};

export const WelcomePage: React.FC = () => {
  const { locale } = useLanguage();
  const { token } = useAuth();
  const navigate = useNavigate();
  const text = copy[locale] || copy.en;

  const [data, setData] = useState<Onboarding | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await saasApi.getOnboarding());
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : text.failed);
    } finally {
      setLoading(false);
    }
  }, [text.failed]);

  useEffect(() => {
    if (token) load();
  }, [token, load]);

  if (!token) {
    return (
      <div className="max-w-2xl mx-auto py-16 text-center text-slate-300">
        <p>Sign in to set up your company.</p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[50vh] gap-3 text-solar-teal">
        <RefreshCw className="w-6 h-6 animate-spin" />
        <span className="font-semibold">{text.loading}</span>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="max-w-3xl mx-auto py-12">
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-6 text-red-200">
          {error || text.failed}
        </div>
      </div>
    );
  }

  const doneCount = data.steps.filter(step => step.done).length;

  return (
    <div className="max-w-3xl mx-auto py-10 space-y-8">
      <header>
        <h1 className="text-2xl font-bold text-white">{text.title}</h1>
        <p className="text-slate-400 mt-2">{text.subtitle}</p>
        <p className="text-sm text-slate-500 mt-3">
          {text.step} {Math.min(doneCount + 1, data.steps.length)} {text.of} {data.steps.length}
        </p>
      </header>

      <ol className="space-y-4">
        {data.steps.map((step, index) => {
          const isNext = !step.done && data.nextStep === step.key;
          return (
            <li
              key={step.key}
              className={`rounded-xl border p-5 ${
                step.done
                  ? 'border-emerald-500/40 bg-emerald-500/5'
                  : isNext
                    ? 'border-solar-teal bg-solar-teal/5'
                    : 'border-slate-700/60 bg-slate-900/60'
              }`}
            >
              <div className="flex items-start gap-4">
                {step.done ? (
                  <CheckCircle2 className="w-6 h-6 text-emerald-400 shrink-0" />
                ) : (
                  <Circle className="w-6 h-6 text-slate-500 shrink-0" />
                )}
                <div className="flex-1">
                  <div className="flex items-baseline justify-between gap-3">
                    <h2 className="font-semibold text-white">
                      {index + 1}. {step.title}
                    </h2>
                    {step.done && (
                      <span className="text-xs uppercase tracking-wide text-emerald-300">{text.done}</span>
                    )}
                  </div>
                  <p className="text-sm text-slate-400 mt-1">{step.detail}</p>
                  {!step.done && (
                    <button
                      type="button"
                      onClick={() => navigate(step.href)}
                      className="mt-3 inline-flex items-center gap-2 rounded-lg bg-solar-teal px-4 py-2 text-sm font-semibold text-slate-950"
                    >
                      {text.open}
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ol>

      <button
        type="button"
        onClick={() => navigate('/dashboard')}
        className="text-sm text-slate-400 underline hover:text-slate-200"
      >
        {text.skip}
      </button>
    </div>
  );
};
