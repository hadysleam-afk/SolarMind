import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardList, RefreshCw, AlertTriangle, Clock } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { api } from '../api/client';

/**
 * The work order board: what is open, what is late, and who is carrying it.
 * Every number here comes from the API; the page computes nothing.
 */

const STATUS_KEYS: Record<string, string> = {
  OPEN: 'woStatusOpen',
  ASSIGNED: 'woStatusAssigned',
  IN_PROGRESS: 'woStatusInProgress',
  DONE: 'woStatusDone',
  VERIFIED: 'woStatusVerified',
  CANCELED: 'woStatusCanceled',
};

const BAND_CLASS: Record<string, string> = {
  URGENT: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  HIGH: 'bg-solar-amber/15 text-solar-amber border-solar-amber/30',
  MEDIUM: 'bg-solar-teal/15 text-solar-teal border-solar-teal/30',
  LOW: 'bg-slate-500/15 text-slate-300 border-slate-500/30',
};

export const WorkOrdersPage: React.FC = () => {
  const { t } = useLanguage();
  const [summary, setSummary] = useState<any | null>(null);
  const [workOrders, setWorkOrders] = useState<any[]>([]);
  const [members, setMembers] = useState<any[]>([]);
  const [status, setStatus] = useState('');
  const [assigneeId, setAssigneeId] = useState('');
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [list, counts, org] = await Promise.all([
        api.getWorkOrders({
          status: status || undefined,
          assigneeId: assigneeId || undefined,
          overdue: overdueOnly || undefined,
        }),
        api.getWorkOrdersSummary(),
        api.getOrg().catch(() => null),
      ]);
      setWorkOrders(list.workOrders || []);
      setSummary(counts);
      setMembers(org?.members || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load the work orders.');
    } finally {
      setLoading(false);
    }
  }, [status, assigneeId, overdueOnly]);

  useEffect(() => {
    void load();
  }, [load]);

  const bandLabel = (band: string) =>
    t((
      band === 'URGENT'
        ? 'woBandUrgent'
        : band === 'HIGH'
          ? 'woBandHigh'
          : band === 'MEDIUM'
            ? 'woBandMedium'
            : 'woBandLow'
    ) as any);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-solar-navy-border/80">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight flex items-center gap-2">
            <ClipboardList className="w-6 h-6 text-solar-teal" />
            {t('woTitle')}
          </h1>
          <p className="text-sm text-slate-400 mt-1 max-w-2xl">{t('woSubtitle')}</p>
        </div>
        <button
          onClick={() => void load()}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-solar-navy-deep/60 border border-solar-navy-border text-slate-200 text-sm font-semibold hover:border-solar-teal/40"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          {t('woRefresh')}
        </button>
      </div>

      {summary && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="glass-panel rounded-2xl p-5 border border-solar-navy-border">
            <p className="text-[10px] uppercase tracking-wider text-slate-400">{t('woOpen')}</p>
            <p className="text-3xl font-extrabold text-white mt-1">{summary.open}</p>
          </div>
          <div className="glass-panel rounded-2xl p-5 border border-solar-navy-border">
            <p className="text-[10px] uppercase tracking-wider text-slate-400">{t('woOverdue')}</p>
            <p className={`text-3xl font-extrabold mt-1 ${summary.overdue > 0 ? 'text-rose-300' : 'text-white'}`}>{summary.overdue}</p>
          </div>
          <div className="glass-panel rounded-2xl p-5 border border-solar-navy-border">
            <p className="text-[10px] uppercase tracking-wider text-slate-400">{t('woUnassigned')}</p>
            <p className="text-3xl font-extrabold text-solar-amber mt-1">{summary.unassigned}</p>
          </div>
        </div>
      )}

      <div className="glass-panel rounded-2xl p-4 border border-solar-navy-border grid grid-cols-1 sm:grid-cols-3 gap-3">
        <label className="text-xs text-slate-400">
          {t('woFilterStatus')}
          <select
            value={status}
            onChange={e => setStatus(e.target.value)}
            className="mt-1 w-full rounded-xl bg-solar-navy-deep/70 border border-solar-navy-border px-3 py-2 text-sm text-white"
          >
            <option value="">{t('woAll')}</option>
            {Object.keys(STATUS_KEYS).map(s => (
              <option key={s} value={s}>
                {t(STATUS_KEYS[s] as any)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-slate-400">
          {t('woFilterAssignee')}
          <select
            value={assigneeId}
            onChange={e => setAssigneeId(e.target.value)}
            className="mt-1 w-full rounded-xl bg-solar-navy-deep/70 border border-solar-navy-border px-3 py-2 text-sm text-white"
          >
            <option value="">{t('woAll')}</option>
            {members.map(m => (
              <option key={m.userId} value={m.userId}>
                {m.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-end gap-2 text-xs text-slate-300 pb-2">
          <input type="checkbox" checked={overdueOnly} onChange={e => setOverdueOnly(e.target.checked)} className="w-4 h-4 accent-rose-400" />
          {t('woOverdueOnly')}
        </label>
      </div>

      {error && <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-200 text-sm">{error}</div>}

      {!error && !loading && workOrders.length === 0 && (
        <div className="glass-panel rounded-2xl p-10 text-center border border-solar-navy-border">
          <ClipboardList className="w-8 h-8 text-slate-500 mx-auto" />
          <p className="mt-3 text-sm font-semibold text-slate-300">{t('woEmpty')}</p>
          <p className="text-xs text-slate-500 mt-1">{t('woEmptyHint')}</p>
        </div>
      )}

      {workOrders.length > 0 && (
        <div className="glass-panel rounded-2xl border border-solar-navy-border overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="text-[11px] uppercase tracking-wider text-slate-400 bg-solar-navy-deep/60 border-b border-solar-navy-border">
                <tr>
                  <th className="px-3 py-3 text-start">{t('woColJob')}</th>
                  <th className="px-3 py-3 text-start">{t('woColSite')}</th>
                  <th className="px-3 py-3 text-start">{t('woColStatus')}</th>
                  <th className="px-3 py-3 text-start">{t('woColPriority')}</th>
                  <th className="px-3 py-3 text-start">{t('woColAssignee')}</th>
                  <th className="px-3 py-3 text-start">{t('woColDue')}</th>
                  <th className="px-3 py-3 text-start">{t('woColLoss')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-solar-navy-border/40">
                {workOrders.map(wo => (
                  <tr key={wo.id} className={wo.isOverdue ? 'bg-rose-500/5' : ''}>
                    <td className="px-3 py-3">
                      <Link to={`/work-orders/${wo.id}`} className="font-semibold text-white hover:text-solar-teal">
                        {wo.title}
                      </Link>
                      <span className="block text-[10px] text-slate-500">{wo.panel?.panelCode || '—'}</span>
                    </td>
                    <td className="px-3 py-3 text-slate-300">{wo.site?.name || '—'}</td>
                    <td className="px-3 py-3 text-slate-300">{t((STATUS_KEYS[wo.status] || 'woStatusOpen') as any)}</td>
                    <td className="px-3 py-3">
                      <span className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${BAND_CLASS[wo.priorityBand] || BAND_CLASS.LOW}`}>
                        {bandLabel(wo.priorityBand)}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-slate-300">{wo.assignee?.name || t('woNobody')}</td>
                    <td className="px-3 py-3 text-slate-300">
                      {wo.dueDate ? (
                        <span className={wo.isOverdue ? 'text-rose-300 font-semibold inline-flex items-center gap-1' : ''}>
                          {wo.isOverdue && <Clock className="w-3 h-3" />}
                          {new Date(wo.dueDate).toLocaleDateString()}
                        </span>
                      ) : (
                        t('woNoDueDate')
                      )}
                    </td>
                    <td className="px-3 py-3 font-mono text-solar-amber">
                      {wo.priorityScore === null ? '—' : `${wo.priorityScore.toFixed(2)} ${wo.currency || ''}`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <p className="text-[11px] text-slate-500 leading-relaxed flex items-start gap-2">
        <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
        {t('woFooter')}
      </p>
    </div>
  );
};

export default WorkOrdersPage;
