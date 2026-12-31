import React, { useEffect, useMemo, useState } from 'react';
import { Upload, FileText, CheckCircle2, AlertTriangle, Loader2 } from 'lucide-react';
import { api } from '../api/client';

/**
 * Importing a day of inverter or string readings.
 *
 * The columns a logger exports are never the same twice, so the file is mapped here: the
 * reader says which column is the timestamp, which is voltage, current, irradiance and
 * temperature. Nothing is written until the preview shows what passed and what was rejected.
 */

const FIELDS: Array<{ key: string; label: string; required: boolean }> = [
  { key: 'timestamp', label: 'Timestamp', required: true },
  { key: 'voltage', label: 'Voltage (V)', required: true },
  { key: 'current', label: 'Current (A)', required: true },
  { key: 'irradiance', label: 'Irradiance (W/m²)', required: true },
  { key: 'temperature', label: 'Ambient temperature (°C)', required: true },
  { key: 'panelCode', label: 'Panel code (optional)', required: false },
];

interface Site { id: string; name: string }

export const ReadingsImportPage: React.FC = () => {
  const [sites, setSites] = useState<Site[]>([]);
  const [siteId, setSiteId] = useState('');
  const [csv, setCsv] = useState('');
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<'preview' | 'import' | null>(null);
  const [result, setResult] = useState<any | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const list = await api.getSites();
        setSites(list);
        if (list.length > 0) setSiteId(list[0].id);
      } catch {
        setError('Could not load your sites.');
      }
    })();
  }, []);

  const headers = useMemo(() => {
    const firstLine = csv.split(/\r?\n/).find(line => line.trim().length > 0) ?? '';
    if (!firstLine) return [] as string[];
    return firstLine.split(',').map(cell => cell.trim().replace(/^"|"$/g, '')).filter(Boolean);
  }, [csv]);

  const readFile = async (file: File) => {
    setError(null);
    setResult(null);
    const text = await file.text();
    setCsv(text);
    setMapping({});
  };

  const post = async (dryRun: boolean) => {
    setBusy(dryRun ? 'preview' : 'import');
    setError(null);
    try {
      const data = await api.importReadings(siteId, { csv, mapping, dryRun });
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The import failed.');
    } finally {
      setBusy(null);
    }
  };

  const canPreview =
    !!siteId && csv.trim().length > 0 && headers.length > 0 &&
    FIELDS.filter(f => f.required).every(f => mapping[f.key]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-white">Import inverter readings</h1>
        <p className="text-xs sm:text-sm text-slate-400 mt-1 max-w-3xl">
          Upload or paste a CSV of readings for one site. Map the columns, preview what will be
          stored and what will be rejected, then import. Nothing is saved before you confirm.
        </p>
      </div>

      <div className="glass-panel rounded-2xl p-4 sm:p-6 border border-solar-navy-border space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="text-xs text-slate-300" htmlFor="import-site">Site</label>
            <select
              id="import-site"
              value={siteId}
              onChange={e => setSiteId(e.target.value)}
              className="mt-1 w-full bg-solar-navy-card border border-solar-navy-border rounded-lg px-3 py-2 text-sm text-white"
            >
              {sites.length === 0 && <option value="">No sites yet</option>}
              {sites.map(site => (
                <option key={site.id} value={site.id}>{site.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs text-slate-300" htmlFor="import-file">CSV file</label>
            <input
              id="import-file"
              type="file"
              accept=".csv,text/csv,text/plain"
              onChange={e => { const f = e.target.files?.[0]; if (f) void readFile(f); }}
              className="mt-1 w-full text-xs text-slate-300 file:mr-3 file:px-3 file:py-2 file:rounded-lg file:border-0 file:bg-solar-teal/15 file:text-solar-teal"
            />
          </div>
        </div>

        <div>
          <label className="text-xs text-slate-300" htmlFor="import-csv">Or paste the CSV</label>
          <textarea
            id="import-csv"
            value={csv}
            onChange={e => { setCsv(e.target.value); setResult(null); }}
            rows={5}
            placeholder={'time,V,A,G,T\n2026-12-30T08:00:00Z,32.1,8.4,720,31'}
            className="mt-1 w-full bg-solar-navy-card border border-solar-navy-border rounded-lg px-3 py-2 text-xs text-white font-mono"
          />
          {headers.length > 0 && (
            <p className="text-[11px] text-slate-400 mt-1">
              Columns found: {headers.join(', ')}
            </p>
          )}
        </div>

        {headers.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {FIELDS.map(field => (
              <div key={field.key}>
                <label className="text-xs text-slate-300" htmlFor={`map-${field.key}`}>
                  {field.label}{field.required ? ' *' : ''}
                </label>
                <select
                  id={`map-${field.key}`}
                  value={mapping[field.key] ?? ''}
                  onChange={e => setMapping({ ...mapping, [field.key]: e.target.value })}
                  className="mt-1 w-full bg-solar-navy-card border border-solar-navy-border rounded-lg px-3 py-2 text-xs text-white"
                >
                  <option value="">— not mapped —</option>
                  {headers.map(h => (
                    <option key={h} value={h}>{h}</option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-wrap gap-3">
          <button
            onClick={() => void post(true)}
            disabled={!canPreview || busy !== null}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-solar-navy-light border border-solar-navy-border text-sm font-semibold text-white disabled:opacity-50"
          >
            {busy === 'preview' ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}
            Preview
          </button>
          <button
            onClick={() => void post(false)}
            disabled={!canPreview || busy !== null || !result}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-solar-teal text-solar-navy-deep text-sm font-bold disabled:opacity-50"
          >
            {busy === 'import' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
            Import {result ? `${result.validRows} rows` : ''}
          </button>
        </div>

        {!result && (
          <p className="text-[11px] text-slate-500">
            Import is enabled after a preview, so you always see the rejected rows first.
          </p>
        )}

        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-400/30 bg-rose-400/10 px-3 py-2 text-xs text-rose-200">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {result && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <span className="inline-flex items-center gap-1.5 text-emerald-300 font-semibold">
                <CheckCircle2 className="w-4 h-4" />
                {result.validRows} valid
              </span>
              <span className="text-slate-300">{result.rejectedRows} rejected</span>
              <span className="text-slate-400">{result.totalRows} rows read</span>
              {result.imported > 0 && (
                <span className="text-solar-teal font-semibold">{result.imported} stored</span>
              )}
            </div>

            {result.errors?.length > 0 && (
              <div className="rounded-xl border border-amber-400/30 bg-amber-400/10 p-3">
                <p className="text-[11px] font-semibold text-amber-200 mb-1">
                  Rows that will not be imported
                </p>
                <ul className="text-[11px] text-amber-100/90 space-y-0.5 max-h-40 overflow-y-auto">
                  {result.errors.map((e: any) => (
                    <li key={e.line}>Line {e.line}: {e.error}</li>
                  ))}
                </ul>
              </div>
            )}

            {result.preview?.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-[11px]">
                  <thead className="text-slate-400 uppercase tracking-wider">
                    <tr>
                      <th className="px-2 py-1 text-start">Line</th>
                      <th className="px-2 py-1 text-start">Timestamp</th>
                      <th className="px-2 py-1 text-start">V</th>
                      <th className="px-2 py-1 text-start">A</th>
                      <th className="px-2 py-1 text-start">W/m²</th>
                      <th className="px-2 py-1 text-start">°C</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-solar-navy-border/40">
                    {result.preview.map((row: any) => (
                      <tr key={row.line}>
                        <td className="px-2 py-1 text-slate-400">{row.line}</td>
                        <td className="px-2 py-1 text-slate-200 font-mono">{row.timestamp}</td>
                        <td className="px-2 py-1 text-slate-200">{row.voltage}</td>
                        <td className="px-2 py-1 text-slate-200">{row.current}</td>
                        <td className="px-2 py-1 text-slate-200">{row.irradiance}</td>
                        <td className="px-2 py-1 text-slate-200">{row.temperature}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
