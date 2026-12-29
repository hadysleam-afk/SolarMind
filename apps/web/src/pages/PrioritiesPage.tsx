import React, { useEffect, useState } from 'react';
import { ListOrdered, RefreshCw, AlertTriangle } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';

/**
 * Open faults ranked by the revenue they are expected to cost, so the first row is
 * the one to fix first.
 */
export const PrioritiesPage: React.FC = () => {
  const { t } = useLanguage();
  const { isDemo } = useAuth();
  const navigate = useNavigate();
  const [opening, setOpening] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const openWorkOrder = async (inspectionId: string) => {
    setOpening(inspectionId);
    setActionError(null);
    try {
      const created = await api.createWorkOrder({ inspectionId });
      navigate(`/work-orders/${created.id}`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not open the work order.');
    } finally {
      setOpening(null);
    }
  };
  const [data, setData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        setData(await api.getPriorities());
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not load the priorities.');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[50vh] text-solar-teal">
        <RefreshCw className="w-6 h-6 animate-spin" />
        <span className="ms-3 font-semibold">{t('loading')}</span>
      </div>
    );
  }

  if (error) {
    return <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-200 text-sm">{error}</div>;
  }

  const items = data?.items || [];
  const totals = data?.totals;
  const currency = items[0]?.currency || '';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-solar-navy-border/80">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight flex items-center gap-2">
            <ListOrdered className="w-6 h-6 text-solar-teal" />
            {t('prioritiesTitle')}
          </h1>
          <p className="text-sm text-slate-400 mt-1 max-w-2xl">{t('prioritiesSubtitle')}</p>
        </div>
        {totals && (
          <div className="px-3 py-2 rounded-xl bg-solar-amber/10 border border-solar-amber/30">
            <p className="text-[10px] uppercase tracking-wider text-slate-400">{t('prioritiesTotal')}</p>
            <p className="text-sm font-bold text-solar-amber">
              {(totals as any).expectedLossBasis === 'MEASURED'
                ? `${Math.round(totals.expectedLoss).toLocaleString()} ${currency}`
                : t('prioritiesNoMoney')}
            </p>
          </div>
        )}
      </div>

      {totals && (totals as any).resolvedIssues > 0 && (
        <p className="text-[11px] text-slate-500">
          {(totals as any).resolvedIssues} {t('prioritiesResolved')}
        </p>
      )}

      {data?.note && (
        <div className="p-3 rounded-xl bg-solar-amber/10 border border-solar-amber/30 text-solar-amber text-xs flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{data.note}</span>
        </div>
      )}

      {actionError && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-200 text-xs">{actionError}</div>
      )}

      <div className="glass-panel rounded-2xl p-6 border border-solar-navy-border">
        {items.length === 0 ? (
          <p className="text-sm text-slate-400 text-center py-8">{t('prioritiesEmpty')}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-start">
              <thead className="text-[11px] uppercase tracking-wider text-slate-400 bg-solar-navy-deep/60 border-b border-solar-navy-border">
                <tr>
                  <th className="px-3 py-3">#</th>
                  <th className="px-3 py-3">{t('prioritiesPanel')}</th>
                  <th className="px-3 py-3">{t('site')}</th>
                  <th className="px-3 py-3">{t('prioritiesFault')}</th>
                  <th className="px-3 py-3">{t('prioritiesSeverity')}</th>
                  <th className="px-3 py-3">{t('prioritiesDays')}</th>
                  <th className="px-3 py-3">{t('prioritiesDaily')}</th>
                  <th className="px-3 py-3">{t('prioritiesExpected')}</th>
                  <th className="px-3 py-3">{t('woOpenWorkOrder')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-solar-navy-border/40">
                {items.map((item: any) => (
                  <tr key={item.inspectionId} className={item.rank === 1 ? 'bg-solar-teal/5' : ''}>
                    <td className="px-3 py-3 font-bold text-solar-teal">{item.rank}</td>
                    <td className="px-3 py-3 font-mono text-white">
                      {item.panelCode}
                      {item.inspectionCount > 1 && (
                        <span className="block text-[10px] font-sans text-slate-500">
                          {item.inspectionCount} inspections
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-slate-300">{item.siteName}</td>
                    <td className="px-3 py-3">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-500/15 text-rose-300 whitespace-nowrap">
                        {item.predictedClass || t('prioritiesUnknown')}
                      </span>
                    </td>
                    <td className="px-3 py-3 font-mono text-slate-300">
                      {item.lossFraction === null || item.lossFraction === undefined
                        ? '—'
                        : `${(item.lossFraction * 100).toFixed(0)}%`}
                      <span
                        className={`block text-[10px] font-sans ${
                          item.basis === 'MEASURED' ? 'text-solar-teal' : 'text-slate-500'
                        }`}
                        title={item.basisNote}
                      >
                        {item.basis === 'MEASURED' ? t('prioritiesMeasured') : t('prioritiesClassGuess')}
                      </span>
                    </td>
                    <td className="px-3 py-3 font-mono text-slate-300">{item.daysOpen}</td>
                    <td className="px-3 py-3 font-mono text-slate-300">
                      {item.dailyLoss === null ? '—' : `${item.dailyLoss.toFixed(2)} ${item.currency || ''}`}
                      {item.dailyEnergyLossKwh ? (
                        <span className="block text-[10px] text-slate-500">{item.dailyEnergyLossKwh.toFixed(2)} kWh</span>
                      ) : null}
                    </td>
                    <td className="px-3 py-3 font-mono font-bold text-solar-amber">
                      {item.expectedLoss === null ? (
                        <span className="text-slate-500 font-sans text-[11px]">{t('prioritiesNoMoney')}</span>
                      ) : (
                        `${item.expectedLoss.toFixed(2)} ${item.currency || ''}`
                      )}
                    </td>
                    <td className="px-3 py-3">
                      <button
                        onClick={() => void openWorkOrder(item.inspectionId)}
                        disabled={isDemo || opening === item.inspectionId}
                        title={isDemo ? t('demoWritesLocked') : undefined}
                        className="px-3 py-1.5 rounded-lg bg-solar-teal hover:bg-solar-teal-hover text-white text-[11px] font-bold disabled:opacity-50 whitespace-nowrap"
                      >
                        {opening === item.inspectionId ? t('woCreating') : t('woOpenWorkOrder')}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <p className="text-[11px] text-slate-500 leading-relaxed">{t('prioritiesFormula')}</p>
    </div>
  );
};
