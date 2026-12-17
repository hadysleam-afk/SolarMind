import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ClipboardList, RefreshCw, History, MessageSquare, Paperclip, CheckCircle2 } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { api } from '../api/client';

/**
 * One work order: everything recorded about it, its history, and the moves the
 * server says this caller may make next. The buttons come from the API, not from
 * a status list copied into the browser.
 */

const STATUS_KEYS: Record<string, string> = {
  OPEN: 'woStatusOpen',
  ASSIGNED: 'woStatusAssigned',
  IN_PROGRESS: 'woStatusInProgress',
  DONE: 'woStatusDone',
  VERIFIED: 'woStatusVerified',
  CANCELED: 'woStatusCanceled',
};

const EVENT_KEYS: Record<string, string> = {
  CREATED: 'woEventCreated',
  ASSIGNED: 'woEventAssigned',
  STATUS_CHANGED: 'woEventStatus',
  PRIORITY_CHANGED: 'woEventPriority',
  DUE_CHANGED: 'woEventDue',
  NOTE: 'woEventNote',
  COST_UPDATED: 'woEventCost',
  PHOTO_ADDED: 'woEventPhoto',
  EDITED: 'woEventEdited',
};

export const WorkOrderDetailPage: React.FC = () => {
  const { id = '' } = useParams();
  const { t } = useLanguage();
  const [wo, setWo] = useState<any | null>(null);
  const [members, setMembers] = useState<any[]>([]);
  const [note, setNote] = useState('');
  const [cost, setCost] = useState('');
  const [parts, setParts] = useState('');
  const [due, setDue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [order, org] = await Promise.all([api.getWorkOrder(id), api.getOrg().catch(() => null)]);
      setWo(order);
      setMembers(org?.members || []);
      setCost(order.costAmount === null || order.costAmount === undefined ? '' : String(order.costAmount));
      setParts(order.partsUsed || '');
      setDue(order.dueDate ? new Date(order.dueDate).toISOString().slice(0, 10) : '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load the work order.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That did not go through.');
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[50vh] text-solar-teal">
        <RefreshCw className="w-6 h-6 animate-spin" />
        <span className="ms-3 font-semibold">{t('loading')}</span>
      </div>
    );
  }

  if (error && !wo) {
    return <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-200 text-sm">{error}</div>;
  }

  const transitions: Array<{ to: string; label: string }> = wo?.availableTransitions || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-solar-navy-border/80">
        <div>
          <Link to="/work-orders" className="text-xs text-slate-400 hover:text-solar-teal">
            {t('woBackToBoard')}
          </Link>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight flex items-center gap-2 mt-1">
            <ClipboardList className="w-6 h-6 text-solar-teal" />
            {wo.title}
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            {t((STATUS_KEYS[wo.status] || 'woStatusOpen') as any)} · {wo.site?.name} · {wo.panel?.panelCode || '—'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {transitions.map(tr => (
            <button
              key={tr.to}
              disabled={busy}
              onClick={() => void run(() => api.transitionWorkOrder(wo.id, tr.to))}
              className={`px-4 py-2 rounded-xl text-sm font-bold border transition-all disabled:opacity-50 ${
                tr.to === 'CANCELED'
                  ? 'border-rose-500/40 text-rose-300 hover:bg-rose-500/10'
                  : tr.to === 'VERIFIED'
                    ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-200 hover:bg-emerald-500/30'
                    : 'bg-solar-teal hover:bg-solar-teal-hover border-solar-teal text-white'
              }`}
            >
              {tr.label}
            </button>
          ))}
        </div>
      </div>

      {error && <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-200 text-sm">{error}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="glass-panel rounded-2xl p-5 border border-solar-navy-border space-y-3 lg:col-span-2">
          <p className="text-[10px] uppercase tracking-wider text-slate-400">{t('woDetails')}</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <p className="text-slate-500">{t('woColAssignee')}</p>
              <p className="text-slate-200 font-semibold">{wo.assignee?.name || t('woNobody')}</p>
            </div>
            <div>
              <p className="text-slate-500">{t('woColDue')}</p>
              <p className={wo.isOverdue ? 'text-rose-300 font-semibold' : 'text-slate-200'}>
                {wo.dueDate ? new Date(wo.dueDate).toLocaleDateString() : t('woNoDueDate')}
              </p>
            </div>
            <div>
              <p className="text-slate-500">{t('woColPriority')}</p>
              <p className="text-slate-200 font-semibold">{wo.priorityBand}</p>
            </div>
            <div>
              <p className="text-slate-500">{t('woFault')}</p>
              <p className="text-slate-200">{wo.predictedClass || '—'}</p>
            </div>
            <div>
              <p className="text-slate-500">{t('woColLoss')}</p>
              <p className="text-solar-amber font-mono">
                {wo.priorityScore === null ? '—' : `${wo.priorityScore.toFixed(2)} ${wo.currency || ''}`}
              </p>
            </div>
            <div>
              <p className="text-slate-500">{t('woOpenedBy')}</p>
              <p className="text-slate-200">{wo.createdBy?.name || '—'}</p>
            </div>
            <div>
              <p className="text-slate-500">{t('woCost')}</p>
              <p className="text-slate-200 font-mono">
                {wo.costAmount === null || wo.costAmount === undefined ? '—' : `${wo.costAmount} ${wo.costCurrency || ''}`}
              </p>
            </div>
            <div className="col-span-2">
              <p className="text-slate-500">{t('woParts')}</p>
              <p className="text-slate-200">{wo.partsUsed || '—'}</p>
            </div>
          </div>
          {wo.description && <p className="text-sm text-slate-300 leading-relaxed pt-2 border-t border-solar-navy-border/60">{wo.description}</p>}
          {wo.inspectionId && (
            <Link to={`/reports/${wo.inspectionId}`} className="inline-block text-xs text-solar-teal hover:underline">
              {t('woOpenInspection')}
            </Link>
          )}
        </div>

        <div className="glass-panel rounded-2xl p-5 border border-solar-navy-border space-y-3">
          <p className="text-[10px] uppercase tracking-wider text-slate-400">{t('woRecordWork')}</p>

          {members.length > 0 && (
            <label className="block text-xs text-slate-400">
              {t('woColAssignee')}
              <select
                value={wo.assignee?.id || ''}
                disabled={busy}
                onChange={e => void run(() => api.updateWorkOrder(wo.id, { assigneeId: e.target.value || null }))}
                className="mt-1 w-full rounded-xl bg-solar-navy-deep/70 border border-solar-navy-border px-3 py-2 text-sm text-white"
              >
                <option value="">{t('woNobody')}</option>
                {members.map(m => (
                  <option key={m.userId} value={m.userId}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className="block text-xs text-slate-400">
            {t('woColDue')}
            <input
              type="date"
              value={due}
              disabled={busy}
              onChange={e => setDue(e.target.value)}
              className="mt-1 w-full rounded-xl bg-solar-navy-deep/70 border border-solar-navy-border px-3 py-2 text-sm text-white"
            />
          </label>

          <div className="grid grid-cols-2 gap-2">
            <label className="block text-xs text-slate-400">
              {t('woCost')}
              <input
                type="number"
                min="0"
                step="0.01"
                value={cost}
                disabled={busy}
                onChange={e => setCost(e.target.value)}
                className="mt-1 w-full rounded-xl bg-solar-navy-deep/70 border border-solar-navy-border px-3 py-2 text-sm text-white"
              />
            </label>
            <label className="block text-xs text-slate-400">
              {t('woParts')}
              <input
                type="text"
                value={parts}
                disabled={busy}
                onChange={e => setParts(e.target.value)}
                className="mt-1 w-full rounded-xl bg-solar-navy-deep/70 border border-solar-navy-border px-3 py-2 text-sm text-white"
              />
            </label>
          </div>

          <button
            disabled={busy}
            onClick={() =>
              void run(() =>
                api.updateWorkOrder(wo.id, {
                  dueDate: due ? new Date(due).toISOString() : null,
                  costAmount: cost === '' ? null : Number(cost),
                  partsUsed: parts || null,
                })
              )
            }
            className="w-full px-4 py-2 rounded-xl bg-solar-navy-deep/60 border border-solar-navy-border text-slate-200 text-sm font-semibold hover:border-solar-teal/40 disabled:opacity-50"
          >
            {t('woSave')}
          </button>

          <div className="pt-3 border-t border-solar-navy-border/60 space-y-2">
            <label className="block text-xs text-slate-400">
              <span className="inline-flex items-center gap-1">
                <MessageSquare className="w-3 h-3" /> {t('woAddNote')}
              </span>
              <textarea
                value={note}
                onChange={e => setNote(e.target.value)}
                rows={2}
                className="mt-1 w-full rounded-xl bg-solar-navy-deep/70 border border-solar-navy-border px-3 py-2 text-sm text-white"
                placeholder={t('woNotePlaceholder')}
              />
            </label>
            <button
              disabled={busy || note.trim().length === 0}
              onClick={() => void run(async () => { await api.addWorkOrderNote(wo.id, note.trim()); setNote(''); })}
              className="w-full px-4 py-2 rounded-xl bg-solar-teal hover:bg-solar-teal-hover text-white text-sm font-bold disabled:opacity-50"
            >
              {t('woAddNote')}
            </button>
          </div>

          <label className="block text-xs text-slate-400 pt-2 border-t border-solar-navy-border/60">
            <span className="inline-flex items-center gap-1">
              <Paperclip className="w-3 h-3" /> {t('woAddPhoto')}
            </span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/bmp"
              disabled={busy}
              onChange={e => {
                const file = e.target.files?.[0];
                if (file) void run(() => api.addWorkOrderPhoto(wo.id, file));
                e.target.value = '';
              }}
              className="mt-1 w-full text-[11px] text-slate-300"
            />
          </label>

          {(wo.photos || []).length > 0 && (
            <div className="grid grid-cols-3 gap-2">
              {wo.photos.map((p: any) => (
                <a key={p.id} href={p.url} target="_blank" rel="noreferrer" className="block rounded-lg overflow-hidden border border-solar-navy-border">
                  <img src={p.url} alt={p.originalFilename || 'work order photo'} className="w-full h-16 object-cover" />
                </a>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="glass-panel rounded-2xl p-5 border border-solar-navy-border">
        <p className="text-[10px] uppercase tracking-wider text-slate-400 flex items-center gap-1">
          <History className="w-3 h-3" /> {t('woHistory')}
        </p>
        <ol className="mt-3 space-y-3">
          {(wo.events || []).map((e: any) => (
            <li key={e.id} className="flex items-start gap-3 text-xs">
              <CheckCircle2 className="w-3.5 h-3.5 text-solar-teal mt-0.5 shrink-0" />
              <div>
                <p className="text-slate-200">
                  <span className="font-semibold">{e.actor?.name || '—'}</span> · {t((EVENT_KEYS[e.kind] || 'woEventEdited') as any)}
                  {e.fromStatus && e.toStatus ? ` (${t((STATUS_KEYS[e.fromStatus] || 'woStatusOpen') as any)} → ${t((STATUS_KEYS[e.toStatus] || 'woStatusOpen') as any)})` : ''}
                </p>
                {e.message && <p className="text-slate-400 mt-0.5">{e.message}</p>}
                <p className="text-[10px] text-slate-500 mt-0.5">{new Date(e.createdAt).toLocaleString()}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
};

export default WorkOrderDetailPage;
