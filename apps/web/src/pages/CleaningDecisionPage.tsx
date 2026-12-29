import React, { useCallback, useEffect, useState } from 'react';
import { Droplets, Calculator, RefreshCw, TrendingDown, CalendarClock, Wallet, ArrowRight } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { demoCleaningFrom } from '../lib/demoData';

interface Site {
  id: string;
  name: string;
  capacityKw: number;
}

/**
 * The cleaning decision: what soiling costs today, how often it pays to clean, and
 * what that is worth per year in the customer's own currency. Every money figure on
 * this screen comes from the numbers entered in the form.
 */
export const CleaningDecisionPage: React.FC = () => {
  const { t } = useLanguage();
  const { isDemo } = useAuth();
  const [sites, setSites] = useState<Site[]>([]);
  const [siteId, setSiteId] = useState('');
  const [data, setData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const [currency, setCurrency] = useState('EGP');
  const [pricePerKwh, setPricePerKwh] = useState('2.5');
  const [cleaningCost, setCleaningCost] = useState('1500');
  const [specificYield, setSpecificYield] = useState('4.5');
  const [soilingRate, setSoilingRate] = useState('0.5');
  const [intervalDays, setIntervalDays] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const list = await api.getSites();
        setSites(list);
        if (list.length > 0) setSiteId(list[0].id);
        else setLoading(false);
      } catch {
        setError(t('cleaningNoSites'));
        setLoading(false);
      }
    })();
  }, [t]);

  const load = useCallback(async (id: string) => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const result = await api.getCleaningDecision(id);
      setData(result);
      if (result.economics) {
        setCurrency(result.economics.currency);
        setPricePerKwh(String(result.economics.pricePerKwh));
        setCleaningCost(String(result.economics.cleaningCostPerVisit));
        setSpecificYield(
          String(result.economics.specificYieldKwhPerKwpPerDay ?? result.defaults.specificYieldKwhPerKwpPerDay)
        );
        setSoilingRate(String((result.economics.soilingRatePerDay ?? result.defaults.soilingRatePerDay) * 100));
        setIntervalDays(result.economics.currentIntervalDays ? String(result.economics.currentIntervalDays) : '');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load the cleaning decision.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (siteId) load(siteId);
  }, [siteId, load]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      await api.saveCleaningEconomics(siteId, {
        currency: currency.trim().toUpperCase(),
        pricePerKwh: Number(pricePerKwh),
        cleaningCostPerVisit: Number(cleaningCost),
        specificYieldKwhPerKwpPerDay: specificYield ? Number(specificYield) : undefined,
        soilingRatePerDay: soilingRate ? Number(soilingRate) / 100 : undefined,
        currentIntervalDays: intervalDays ? Number(intervalDays) : undefined,
      });
      setSaved(true);
      await load(siteId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the economics.');
    } finally {
      setSaving(false);
    }
  };

  if (loading && !data) {
    return (
      <div className="flex items-center justify-center min-h-[50vh] text-solar-teal">
        <RefreshCw className="w-6 h-6 animate-spin" />
        <span className="ms-3 font-semibold">{t('loading')}</span>
      </div>
    );
  }

  if (sites.length === 0) {
    return (
      <div className="glass-panel rounded-2xl p-8 border border-solar-navy-border text-center">
        <p className="text-white font-bold">{t('cleaningNoSites')}</p>
      </div>
    );
  }

  // In the demo the example is recomputed here, so changing a number changes the answer.
  const demoPayload = isDemo
    ? demoCleaningFrom({
        capacityKw: data?.site?.capacityKw ?? 5200,
        pricePerKwh: Number(pricePerKwh) || 0,
        cleaningCostPerVisit: Number(cleaningCost) || 0,
        specificYield: Number(specificYield) || 4.5,
        soilingRate: (Number(soilingRate) || 0) / 100,
        currentLoss: data?.soiling?.siteLossFraction ?? 0.031,
        currentIntervalDays: intervalDays ? Number(intervalDays) : null,
        currency: currency.trim().toUpperCase() || 'USD',
      })
    : null;

  const soiling = demoPayload?.soiling ?? data?.soiling;
  const decision = demoPayload?.decision ?? data?.decision;
  const money = (value: number | null | undefined) =>
    value === null || value === undefined
      ? '—'
      : `${Math.round(value).toLocaleString()} ${data?.site?.currency || currency}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-solar-navy-border/80">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight flex items-center gap-2">
            <Droplets className="w-6 h-6 text-solar-teal" />
            {t('cleaningTitle')}
          </h1>
          <p className="text-sm text-slate-400 mt-1 max-w-2xl">{t('cleaningSubtitle')}</p>
        </div>
        <select
          value={siteId}
          onChange={e => setSiteId(e.target.value)}
          className="bg-solar-navy-card border border-solar-navy-border rounded-xl px-3 py-2 text-white text-sm"
        >
          {sites.map(s => (
            <option key={s.id} value={s.id}>
              {s.name} · {s.capacityKw} kW
            </option>
          ))}
        </select>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-200 text-sm">{error}</div>
      )}

      {soiling && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="glass-panel rounded-2xl p-5 border border-solar-navy-border">
            <p className="text-[11px] uppercase tracking-wider text-slate-400">{t('cleaningCurrentLoss')}</p>
            <p className="text-3xl font-extrabold text-white mt-1">
              {soiling.siteLossFraction === null ? '—' : `${(soiling.siteLossFraction * 100).toFixed(1)}%`}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              {soiling.readings} {soiling.readings === 1 ? t('cleaningReadingsOne') : t('cleaningReadings')} ·{' '}
              {soiling.panelsMeasured} {soiling.panelsMeasured === 1 ? t('cleaningPanelsOne') : t('cleaningPanels')}
            </p>
            <p className="text-[10px] text-slate-500 mt-1">
              {(soiling as any).isMeasuredSoiling === false ? t('cleaningIndicatorTag') : null}
            </p>
          </div>
          <div className="glass-panel rounded-2xl p-5 border border-solar-navy-border">
            <p className="text-[11px] uppercase tracking-wider text-slate-400">{t('cleaningDailyLoss')}</p>
            <p className="text-3xl font-extrabold text-solar-amber mt-1">
              {money(decision?.dailyRevenueLostToSoiling)}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">{t('cleaningPerDay')}</p>
            {decision?.basis && (
              <p className="text-[10px] text-slate-500 mt-2 leading-snug">
                <span className="font-semibold text-slate-400">
                  {decision.basis.money === 'MEASURED' ? t('basisMeasured') : t('basisEstimated')}
                </span>{' '}
                · {decision.basis.note}
              </p>
            )}
          </div>
          <div className="glass-panel rounded-2xl p-5 border border-solar-navy-border">
            <p className="text-[11px] uppercase tracking-wider text-slate-400">{t('cleaningOptimalInterval')}</p>
            <p className="text-3xl font-extrabold text-white mt-1">
              {decision?.optimalIntervalDays ? `${Math.round(decision.optimalIntervalDays)}` : '—'}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              {t('cleaningDays')} · {t('cleaningLossAtClean')}{' '}
              {decision?.lossAtOptimalCleaning ? `${(decision.lossAtOptimalCleaning * 100).toFixed(1)}%` : '—'}
            </p>
          </div>
          <div className="glass-panel rounded-2xl p-5 border border-solar-navy-border">
            <p className="text-[11px] uppercase tracking-wider text-slate-400">{t('cleaningAction')}</p>
            <p
              className={`text-2xl font-extrabold mt-1 ${
                decision?.recommendation === 'CLEAN_NOW' ? 'text-solar-amber' : 'text-emerald-400'
              }`}
            >
              {decision?.recommendation === 'CLEAN_NOW'
                ? t('cleaningCleanNow')
                : decision?.recommendation === 'WAIT'
                ? t('cleaningWait')
                : '—'}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              {decision?.recommendation === 'WAIT' && decision.daysUntilNextCleaning !== null
                ? `${t('cleaningInDays')} ${decision.daysUntilNextCleaning} ${
                    decision.daysUntilNextCleaning === 1 ? t('cleaningDay') : t('cleaningDays')
                  }`
                : ''}
            </p>
          </div>
        </div>
      )}

      {decision && (
        <div className="glass-panel rounded-2xl p-6 border border-solar-navy-border space-y-2">
          <h3 className="font-bold text-white text-base flex items-center gap-2">
            <Wallet className="w-4 h-4 text-solar-teal" />
            {t('cleaningSavingTitle')}
          </h3>
          <div className="flex flex-wrap gap-x-8 gap-y-2 text-sm">
            <span className="text-slate-300">
              {t('cleaningAnnualOptimal')}: <b className="text-white">{money(decision.annualCostAtOptimalInterval)}</b>
            </span>
            <span className="text-slate-300">
              {t('cleaningAnnualCurrent')}: <b className="text-white">{money(decision.currentIntervalCostPerYear)}</b>
            </span>
            <span className="text-slate-300">
              {t('cleaningAnnualSaving')}:{' '}
              <b
                className={
                  decision.annualSavingsVersusCurrentInterval && decision.annualSavingsVersusCurrentInterval > 0
                    ? 'text-emerald-400'
                    : 'text-white'
                }
              >
                {money(decision.annualSavingsVersusCurrentInterval)}
              </b>
            </span>
          </div>
          <ul className="text-[11px] text-slate-500 space-y-1 pt-2">
            {decision.notes?.map((note: string, i: number) => (
              <li key={i}>· {note}</li>
            ))}
          </ul>

          {isDemo && (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 mt-1 border-t border-solar-navy-border/60">
              <p className="text-xs text-slate-300 leading-relaxed max-w-xl">{t('demoBookCallLine')}</p>
              <a
                href="mailto:hadysleam@gmail.com?subject=SolarMind%20-%2015%20minutes%20about%20our%20site"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-solar-teal hover:bg-solar-teal-hover text-white text-xs font-bold shadow-glow transition-colors"
              >
                <CalendarClock className="w-4 h-4" />
                <span>{t('demoBookCall')}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </a>
            </div>
          )}
        </div>
      )}

      <form onSubmit={handleSave} className="glass-panel rounded-2xl p-6 border border-solar-navy-border space-y-4">
        <h3 className="font-bold text-white text-base flex items-center gap-2">
          <Calculator className="w-4 h-4 text-solar-teal" />
          {t('cleaningYourNumbers')}
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
          {[
            { id: 'currency', label: t('cleaningCurrency'), value: currency, set: setCurrency, type: 'text' },
            { id: 'price', label: t('cleaningPrice'), value: pricePerKwh, set: setPricePerKwh, type: 'number' },
            { id: 'cost', label: t('cleaningCost'), value: cleaningCost, set: setCleaningCost, type: 'number' },
            { id: 'yield', label: t('cleaningYield'), value: specificYield, set: setSpecificYield, type: 'number' },
            { id: 'rate', label: t('cleaningRate'), value: soilingRate, set: setSoilingRate, type: 'number' },
            {
              id: 'interval',
              label: t('cleaningCurrentInterval'),
              value: intervalDays,
              set: setIntervalDays,
              type: 'number',
            },
          ].map(field => (
            <div key={field.id}>
              <label className="text-slate-300" htmlFor={`cd-${field.id}`}>
                {field.label}
              </label>
              <input
                id={`cd-${field.id}`}
                type={field.type}
                step="any"
                dir="ltr"
                value={field.value}
                onChange={e => field.set(e.target.value)}
                className="w-full mt-1 bg-solar-navy-card border border-solar-navy-border rounded-xl px-3 py-2 text-white font-mono"
              />
            </div>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {isDemo ? (
            <span className="text-[11px] text-solar-amber">{t('demoWritesLocked')}</span>
          ) : (
            <>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-xl bg-solar-teal hover:bg-solar-teal-hover text-white text-sm font-bold disabled:bg-slate-600"
              >
                {saving ? t('loading') : t('save')}
              </button>
              {saved && <span className="text-xs text-emerald-400">{t('cleaningSaved')}</span>}
            </>
          )}
        </div>
        <p className="text-[11px] text-slate-500 leading-relaxed flex items-start gap-1.5">
          <TrendingDown className="w-3.5 h-3.5 mt-0.5 shrink-0" />
          {t('cleaningDefaultsNote')}
        </p>
        <p className="text-[11px] text-slate-500 leading-relaxed flex items-start gap-1.5">
          <CalendarClock className="w-3.5 h-3.5 mt-0.5 shrink-0" />
          {soiling?.panels?.[0]?.basis}
        </p>
      </form>
    </div>
  );
};
