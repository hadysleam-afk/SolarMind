import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  FileText,
  RefreshCw,
  AlertCircle,
  ArrowRight,
  Camera,
  User as UserIcon,
  Filter,
  Inbox,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { api, InspectionHistoryItem } from '../api/client';
import { DemoBadge } from '../components/common/DemoBadge';
import { formatDateTime } from '../lib/format';

const CLASS_COLORS: Record<string, string> = {
  Clean: '#10B981',
  'Bird-Drop': '#F59E0B',
  Dusty: '#D97706',
  'Snow-Covered': '#06B6D4',
  'Electrical-Damage': '#EF4444',
  'Physical-Damage': '#8B5CF6',
};

const STATUS_STYLES: Record<string, string> = {
  COMPLETED: 'bg-emerald-500/20 text-emerald-300',
  REVIEW_NEEDED: 'bg-amber-500/20 text-amber-300',
  FLAGGED: 'bg-rose-500/20 text-rose-300',
};

export const InspectionReportsListPage: React.FC = () => {
  const { t, isRtl } = useLanguage();
  const { user, isDemo } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const panelFilter = searchParams.get('panel') || '';
  const [scope, setScope] = useState<'mine' | 'all'>(isDemo ? 'all' : 'mine');
  const [statusFilter, setStatusFilter] = useState('');
  const [classFilter, setClassFilter] = useState('');

  const [items, setItems] = useState<InspectionHistoryItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getInspections({
        mine: scope === 'mine',
        panelId: panelFilter || undefined,
        status: statusFilter || undefined,
        predictedClass: classFilter || undefined,
        limit: 100,
      });
      setItems(data.inspections);
      setTotal(data.total);
    } catch (err: any) {
      setItems([]);
      setTotal(0);
      setError(err?.message || 'Could not load the inspection history.');
    } finally {
      setLoading(false);
    }
  }, [scope, panelFilter, statusFilter, classFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const classes = useMemo(
    () => ['Clean', 'Bird-Drop', 'Dusty', 'Snow-Covered', 'Electrical-Damage', 'Physical-Damage'],
    []
  );

  const clearPanelFilter = () => {
    const next = new URLSearchParams(searchParams);
    next.delete('panel');
    setSearchParams(next);
  };

  return (
    <div className="space-y-8">
      {/* Page header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-solar-navy-border/80">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              {t('reportsTitle')}
            </h1>
            {/* A visitor's list is sample data; a signed-in account's list is its own records,
                so it must not wear the demo label. */}
            {isDemo && <DemoBadge type="demo" />}
          </div>
          <p className="text-sm text-slate-400 mt-1 max-w-2xl">{t('reportsSubtitle')}</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={load}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-solar-navy-light text-slate-300 hover:text-white border border-solar-navy-border text-xs font-semibold transition-colors"
            title={t('refresh')}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{t('refresh')}</span>
          </button>
          <Link
            to="/studio"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-solar-teal hover:bg-solar-teal-hover text-white text-xs font-bold shadow-glow transition-all"
          >
            <Camera className="w-3.5 h-3.5" />
            <span>{t('newInspection')}</span>
          </Link>
        </div>
      </div>

      {/* Scope + filters */}
      <div className="glass-panel rounded-2xl p-4 border border-solar-navy-border flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setScope('mine')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
              scope === 'mine'
                ? 'bg-solar-teal/20 text-solar-teal border border-solar-teal/40'
                : 'bg-solar-navy-card text-slate-400 border border-solar-navy-border hover:text-white'
            }`}
          >
            <UserIcon className="w-3.5 h-3.5" />
            <span>{t('scopeMine')}</span>
          </button>
          <button
            onClick={() => setScope('all')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
              scope === 'all'
                ? 'bg-solar-teal/20 text-solar-teal border border-solar-teal/40'
                : 'bg-solar-navy-card text-slate-400 border border-solar-navy-border hover:text-white'
            }`}
          >
            <Inbox className="w-3.5 h-3.5" />
            <span>{t('scopeAll')}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {panelFilter && (
            <button
              onClick={clearPanelFilter}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-solar-teal/15 text-solar-teal border border-solar-teal/30 text-[11px] font-mono"
              title={t('clearFilter')}
            >
              <Filter className="w-3 h-3" />
              <span>{panelFilter}</span>
              <span className="font-sans font-bold">×</span>
            </button>
          )}

          <select
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value)}
            className="bg-solar-navy-deep border border-solar-navy-border rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-solar-teal"
          >
            <option value="">{t('allStatuses')}</option>
            <option value="COMPLETED">COMPLETED</option>
            <option value="REVIEW_NEEDED">REVIEW_NEEDED</option>
            <option value="FLAGGED">FLAGGED</option>
          </select>

          <select
            value={classFilter}
            onChange={e => setClassFilter(e.target.value)}
            className="bg-solar-navy-deep border border-solar-navy-border rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-solar-teal"
          >
            <option value="">{t('allClasses')}</option>
            {classes.map(c => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      </div>

      {scope === 'mine' && isDemo && (
        <div className="p-3.5 rounded-xl bg-solar-amber/10 border border-solar-amber/30 text-solar-amber text-xs flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            {t('demoSessionHistoryNote')}{' '}
            <Link to="/settings" className="underline font-semibold">
              {t('signInHere')}
            </Link>
          </span>
        </div>
      )}

      {/* Table / states */}
      <div className="glass-panel rounded-2xl p-6 border border-solar-navy-border space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-white text-base">
            {scope === 'mine' ? t('myReadingsTitle') : t('allReadingsTitle')}
          </h3>
          <span className="text-xs text-slate-400">
            {loading ? t('loading') : t('readingsCount').replace('{count}', String(total))}
          </span>
        </div>

        {loading && (
          <div className="flex items-center justify-center py-16 text-solar-teal gap-3">
            <RefreshCw className="w-5 h-5 animate-spin" />
            <span className="text-sm font-semibold">{t('loading')}</span>
          </div>
        )}

        {!loading && error && (
          <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs space-y-3">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
            <button
              onClick={load}
              className="px-3 py-1.5 rounded-lg bg-rose-500/20 text-rose-200 font-semibold border border-rose-500/30"
            >
              {t('retry')}
            </button>
          </div>
        )}

        {!loading && !error && items.length === 0 && (
          <div className="py-16 text-center space-y-4">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-solar-navy-light text-slate-400 flex items-center justify-center border border-solar-navy-border">
              <FileText className="w-6 h-6 text-solar-teal" />
            </div>
            <div className="space-y-1">
              <h4 className="text-sm font-bold text-white">{t('emptyReportsTitle')}</h4>
              <p className="text-xs text-slate-400 max-w-sm mx-auto">{t('emptyReportsBody')}</p>
            </div>
            <Link
              to="/studio"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-solar-teal text-white text-xs font-bold shadow-glow"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>{t('newInspection')}</span>
            </Link>
          </div>
        )}

        {!loading && !error && items.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-start">
              <thead className="text-[11px] uppercase tracking-wider text-slate-400 bg-solar-navy-deep/60 border-b border-solar-navy-border">
                <tr>
                  <th className="px-4 py-3 text-start">{t('colDate')}</th>
                  <th className="px-4 py-3 text-start">{t('colModule')}</th>
                  <th className="px-4 py-3 text-start">{t('colSite')}</th>
                  <th className="px-4 py-3 text-start">{t('colClass')}</th>
                  <th className="px-4 py-3 text-start">{t('colConfidence')}</th>
                  <th className="px-4 py-3 text-start">{t('colStatus')}</th>
                  <th className="px-4 py-3 text-start">{t('colOwner')}</th>
                  <th className="px-4 py-3 text-end">{t('colAction')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-solar-navy-border/40">
                {items.map(item => (
                  <tr key={item.id} className="hover:bg-solar-navy-light/40 transition-colors">
                    <td className="px-4 py-3.5 text-slate-400 font-mono whitespace-nowrap">
                      <span dir="ltr" className="inline-block">
                        {formatDateTime(item.inspectionDate)}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 font-bold font-mono text-white whitespace-nowrap">
                      <span dir="ltr" className="inline-block">
                        {item.panel?.panelCode || '—'}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-slate-300">{item.panel?.site?.name || '—'}</td>
                    <td className="px-4 py-3.5">
                      {item.prediction ? (
                        <span
                          className="inline-flex items-center gap-1.5 font-semibold px-2 py-0.5 rounded-full text-[11px] whitespace-nowrap"
                          style={{
                            backgroundColor: `${CLASS_COLORS[item.prediction.predictedClass] || '#1AAE9F'}20`,
                            color: CLASS_COLORS[item.prediction.predictedClass] || '#1AAE9F',
                          }}
                        >
                          {item.prediction.predictedClass}
                        </span>
                      ) : (
                        <span className="text-slate-500">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-slate-300">
                      {item.prediction ? `${(item.prediction.confidence * 100).toFixed(1)}%` : '—'}
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                          STATUS_STYLES[item.status] || 'bg-slate-500/20 text-slate-300'
                        }`}
                      >
                        {item.status}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-slate-400">{item.user?.name || t('unknownOwner')}</td>
                    <td className="px-4 py-3.5 text-end">
                      <Link
                        to={`/reports/${item.id}`}
                        className="inline-flex items-center gap-1 text-solar-teal hover:underline font-semibold whitespace-nowrap"
                      >
                        <span>{t('openReport')}</span>
                        <ArrowRight className={`w-3.5 h-3.5 ${isRtl ? 'rotate-180' : ''}`} />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
