import React, { useEffect, useState } from 'react';
import { Upload, CheckCircle2, AlertTriangle, Loader2, ImageIcon } from 'lucide-react';
import { api } from '../api/client';
import { useLanguage } from '../context/LanguageContext';

/**
 * Uploading a set of module photos for one site in a single go.
 *
 * A crew walks a string and photographs module after module; typing them in one at a time is
 * how the pilot stops being used. Every photo gets its own row and its own answer, so one bad
 * file does not throw away the rest, and a low-confidence result is shown as needing a
 * technician rather than as an answer.
 */

interface Site { id: string; name: string }
interface Panel { id: string; panelCode: string }

interface BatchResult {
  index: number;
  filename: string;
  status: 'saved' | 'failed';
  inspectionId?: string;
  predictedClass?: string;
  confidence?: number;
  needsReview?: boolean;
  error?: string;
}

export const BatchUploadPage: React.FC = () => {
  const { t } = useLanguage();
  const [sites, setSites] = useState<Site[]>([]);
  const [panels, setPanels] = useState<Panel[]>([]);
  const [siteId, setSiteId] = useState('');
  const [panelId, setPanelId] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<BatchResult[] | null>(null);
  const [summary, setSummary] = useState<{ total: number; saved: number; failed: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const list = await api.getSites();
        setSites(list);
        if (list.length > 0) setSiteId(list[0].id);
      } catch {
        setError(t('batchNoSites'));
      }
    })();
  }, []);

  useEffect(() => {
    if (!siteId) return;
    (async () => {
      try {
        const list = await api.getPanels(siteId);
        setPanels(list);
        setPanelId(list.length > 0 ? list[0].id : '');
      } catch {
        setPanels([]);
        setPanelId('');
      }
    })();
  }, [siteId]);

  const upload = async () => {
    if (!siteId || !panelId || files.length === 0) return;
    setBusy(true);
    setError(null);
    setResults(null);
    setSummary(null);
    try {
      const form = new FormData();
      form.append('siteId', siteId);
      form.append('panelId', panelId);
      files.forEach((file) => form.append('images', file, file.name));
      const data = await api.batchUploadInspections(form);
      setSummary(data.summary);
      setResults(data.results);
    } catch (err: any) {
      setError(err?.message || t('batchFailed'));
    } finally {
      setBusy(false);
    }
  };

  const statusCell = (row: BatchResult) => {
    if (row.status === 'failed') {
      return (
        <span className="inline-flex items-center gap-1.5 text-red-400">
          <AlertTriangle className="h-4 w-4" />
          {row.error || t('batchRowFailed')}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-emerald-400">
        <CheckCircle2 className="h-4 w-4" />
        {row.needsReview ? t('batchRowReview') : t('batchRowSaved')}
      </span>
    );
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <h1 className="text-2xl font-semibold text-white">{t('batchTitle')}</h1>
      <p className="mt-2 max-w-3xl text-sm text-slate-400">{t('batchSubtitle')}</p>

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-sm text-slate-300">{t('batchSite')}</span>
          <select
            value={siteId}
            onChange={(e) => setSiteId(e.target.value)}
            className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
          >
            {sites.map((site) => (
              <option key={site.id} value={site.id}>{site.name}</option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="mb-1 block text-sm text-slate-300">{t('batchPanel')}</span>
          <select
            value={panelId}
            onChange={(e) => setPanelId(e.target.value)}
            className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
          >
            {panels.map((panel) => (
              <option key={panel.id} value={panel.id}>{panel.panelCode}</option>
            ))}
          </select>
        </label>
      </div>

      <label className="mt-4 flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-700 bg-slate-900/40 px-4 py-8 text-center">
        <Upload className="h-6 w-6 text-slate-400" />
        <span className="text-sm text-slate-300">
          {files.length > 0 ? t('batchChosen').replace('{n}', String(files.length)) : t('batchChoose')}
        </span>
        <span className="text-xs text-slate-500">{t('batchHint')}</span>
        <input
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp,image/bmp"
          className="hidden"
          onChange={(e) => {
            setFiles(Array.from(e.target.files ?? []));
            setResults(null);
            setSummary(null);
          }}
        />
      </label>

      <div className="mt-4 flex items-center gap-3">
        <button
          onClick={upload}
          disabled={busy || files.length === 0 || !panelId}
          className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-40"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImageIcon className="h-4 w-4" />}
          {busy ? t('batchUploading') : t('batchUpload')}
        </button>
        {files.length > 0 && (
          <button
            onClick={() => { setFiles([]); setResults(null); setSummary(null); }}
            className="text-sm text-slate-400 hover:text-slate-200"
          >
            {t('batchClear')}
          </button>
        )}
      </div>

      {error && (
        <div className="mt-4 rounded-lg border border-red-900 bg-red-950/40 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      )}

      {summary && (
        <p className="mt-6 text-sm text-slate-300">
          {t('batchSummary')
            .replace('{saved}', String(summary.saved))
            .replace('{total}', String(summary.total))}
        </p>
      )}

      {results && results.length > 0 && (
        <div className="mt-3 overflow-hidden rounded-xl border border-slate-800">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-900 text-xs uppercase tracking-wide text-slate-400">
              <tr>
                <th className="px-4 py-2">{t('batchColFile')}</th>
                <th className="px-4 py-2">{t('batchColStatus')}</th>
                <th className="px-4 py-2">{t('batchColClass')}</th>
                <th className="px-4 py-2">{t('batchColConfidence')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800 bg-slate-950/40">
              {results.map((row) => (
                <tr key={`${row.index}-${row.filename}`}>
                  <td className="px-4 py-2 text-slate-200">{row.filename}</td>
                  <td className="px-4 py-2">{statusCell(row)}</td>
                  <td className="px-4 py-2 text-slate-300">{row.predictedClass ?? '—'}</td>
                  <td className="px-4 py-2 text-slate-300">
                    {row.confidence !== undefined ? `${(row.confidence * 100).toFixed(1)}%` : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="mt-6 text-xs text-slate-500">{t('batchNote')}</p>
    </div>
  );
};

export default BatchUploadPage;
