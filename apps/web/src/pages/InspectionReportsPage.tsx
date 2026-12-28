import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  FileText,
  Printer,
  ShieldCheck,
  ShieldAlert,
  Calendar,
  ArrowLeft,
  ArrowRight,
  Sun,
  Layers,
  Calculator,
  Camera,
  RefreshCw,
  User as UserIcon,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { api } from '../api/client';
import { DemoBadge } from '../components/common/DemoBadge';
import { formatDateTime } from '../lib/format';

export const InspectionReportsPage: React.FC = () => {
  const [pdfBusy, setPdfBusy] = React.useState<string | null>(null);
  const [pdfError, setPdfError] = React.useState<string | null>(null);

  /**
   * Build the report and hand it to the reader.
   *
   * The tab is opened inside the click, before anything is awaited: a window.open after an
   * await has lost the user gesture, so the browser blocks it and leaves an empty tab. If the
   * tab is blocked anyway, the file is saved instead, and a failure says so on the page rather
   * than in a tab that never loads.
   */
  const openPdf = async (lang: 'ar' | 'en') => {
    setPdfBusy(lang);
    setPdfError(null);
    const tab = window.open('', '_blank');
    if (tab) {
      tab.document.title = 'Building the report…';
      tab.document.body.innerHTML =
        '<p style="font-family:system-ui,sans-serif;padding:24px;color:#334155">Building the PDF…</p>';
    }
    try {
      const { url, filename } = await api.getInspectionReportPdf(id || '', lang);
      if (tab && !tab.closed) {
        tab.location.href = url;
        window.setTimeout(() => URL.revokeObjectURL(url), 120000);
      } else {
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 120000);
      }
    } catch (err) {
      if (tab && !tab.closed) tab.close();
      setPdfError(err instanceof Error ? err.message : 'Could not build the PDF.');
    } finally {
      setPdfBusy(null);
    }
  };
  const { id } = useParams<{ id: string }>();
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);

  // The photo is served behind the same session as the report, so it is fetched rather than
  // pointed at with an <img src>: a bare URL would arrive without the token.
  useEffect(() => {
    let revoked: string | null = null;
    setPhotoUrl(null);
    if (!id) return;
    api
      .getInspectionImage(id)
      .then(url => {
        if (!url) return;
        revoked = url;
        setPhotoUrl(url);
      })
      .catch(() => setPhotoUrl(null));
    return () => {
      if (revoked) URL.revokeObjectURL(revoked);
    };
  }, [id]);
  const { t, isRtl } = useLanguage();
  const [report, setReport] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setOffline(false);

    if (!id) {
      setReport(null);
      setLoading(false);
      return;
    }

    api.getInspectionReport(id).then(result => {
      if (!active) return;
      setReport(result.report);
      setOffline(result.offline);
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, [id]);

  const handlePrint = () => {
    window.print();
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[50vh] gap-3 text-solar-teal">
        <RefreshCw className="w-5 h-5 animate-spin" />
        <span className="text-sm font-semibold">{t('loading')}</span>
      </div>
    );
  }

  if (!report) {
    return (
      <div className="max-w-2xl mx-auto py-10">
        <div className="glass-panel rounded-3xl p-8 border border-solar-navy-border text-center space-y-4">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-solar-amber/15 text-solar-amber border border-solar-amber/30 flex items-center justify-center">
            <FileText className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h1 className="text-lg font-bold text-white">{t('reportNotFoundTitle')}</h1>
            <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
              {t('reportNotFoundBody')}
            </p>
          </div>
          {id && (
            <p className="text-[11px] font-mono text-slate-500" dir="ltr">
              {id}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
            <Link
              to="/reports"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-solar-teal hover:bg-solar-teal-hover text-white text-xs font-bold shadow-glow"
            >
              <ArrowLeft className={`w-3.5 h-3.5 ${isRtl ? 'rotate-180' : ''}`} />
              <span>{t('backToReports')}</span>
            </Link>
            <Link
              to="/studio"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-solar-navy-light text-slate-200 hover:text-white border border-solar-navy-border text-xs font-semibold"
            >
              <Camera className="w-3.5 h-3.5 text-solar-teal" />
              <span>{t('newInspection')}</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Top Action Bar (hidden when printing) */}
      <div className="space-y-3 pb-4 border-b border-solar-navy-border/80 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/reports"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-white transition-colors"
          >
            <ArrowLeft className={`w-4 h-4 ${isRtl ? 'rotate-180' : ''}`} />
            <span>{t('backToReports')}</span>
          </Link>

          <div className="flex items-center gap-2">
            <DemoBadge type={report.aiInspection.isMockMode ? 'demo' : 'verified'} />
            <button
              onClick={() => openPdf('en')}
              disabled={pdfBusy !== null}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-solar-navy-light border border-solar-teal/40 hover:border-solar-teal text-solar-teal text-xs font-bold transition-all disabled:opacity-60"
            >
              <FileText className="w-4 h-4" />
              <span>{pdfBusy === 'en' ? 'Building PDF…' : 'PDF (EN)'}</span>
            </button>
            <button
              onClick={() => openPdf('ar')}
              disabled={pdfBusy !== null}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-solar-navy-light border border-solar-teal/40 hover:border-solar-teal text-solar-teal text-xs font-bold transition-all disabled:opacity-60"
            >
              <FileText className="w-4 h-4" />
              <span>{pdfBusy === 'ar' ? 'Building PDF…' : 'PDF (AR)'}</span>
            </button>
            <button
              onClick={handlePrint}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-solar-teal hover:bg-solar-teal-hover text-white text-xs font-bold shadow-glow transition-all"
            >
              <Printer className="w-4 h-4" />
              <span>Print Engineering Sheet</span>
            </button>
          </div>
        </div>

        {pdfError && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-[11px]">
            {pdfError}
          </div>
        )}

        {offline && (
          <div className="p-3 rounded-xl bg-solar-amber/10 border border-solar-amber/30 text-solar-amber text-[11px] flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{t('reportOfflineNote')}</span>
          </div>
        )}

        {/* Chain to the rest of the app: same module, same numbers, same account */}
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          {report.panel?.panelCode && (
            <Link
              to={`/studio?panelId=${encodeURIComponent(report.panel.id || '')}&panelCode=${encodeURIComponent(
                report.panel.panelCode
              )}`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-solar-navy-light text-slate-200 hover:text-white border border-solar-navy-border font-semibold"
            >
              <Camera className="w-3.5 h-3.5 text-solar-teal" />
              <span>{t('runOnThisPanel')}</span>
            </Link>
          )}
          {report.panel?.panelCode && (
            <Link
              to={`/assets?panel=${encodeURIComponent(report.panel.panelCode)}`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-solar-navy-light text-slate-200 hover:text-white border border-solar-navy-border font-semibold"
            >
              <Layers className="w-3.5 h-3.5 text-solar-amber" />
              <span>{t('panelInAssets')}</span>
            </Link>
          )}
          {report.physicalTelemetry && (
            <Link
              to={`/physics?voltage=${report.physicalTelemetry.voltageVolts}&current=${report.physicalTelemetry.currentAmperes}&irradiance=${report.physicalTelemetry.irradianceWm2}&ambient=${report.physicalTelemetry.ambientTempC}`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-solar-navy-light text-slate-200 hover:text-white border border-solar-navy-border font-semibold"
            >
              <Calculator className="w-3.5 h-3.5 text-cyan-400" />
              <span>{t('sendToPhysicsLab')}</span>
              <ArrowRight className={`w-3 h-3 ${isRtl ? 'rotate-180' : ''}`} />
            </Link>
          )}
          {report.inspector && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-slate-400">
              <UserIcon className="w-3.5 h-3.5" />
              <span>
                {t('recordedBy')}: {report.inspector}
              </span>
            </span>
          )}
        </div>
      </div>

      {/* Printable Formal Engineering Document Sheet */}
      <div className="glass-panel bg-solar-navy-card/90 rounded-3xl p-8 sm:p-10 border border-solar-navy-border space-y-8 shadow-2xl print:bg-white print:text-black print:p-0 print:border-none print:shadow-none">
        {/* Document Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-solar-navy-border/80 print:border-black">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-solar-teal text-white flex items-center justify-center shadow-glow print:bg-black">
              <Sun className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-white print:text-black tracking-tight">
                SolarMind AI — Field Engineering Inspection Report
              </h1>
              <p className="text-xs text-slate-400 print:text-gray-600 font-mono mt-0.5">
                Report Identifier: {report.reportId} | Generated: {formatDateTime(report.generatedAt)}
              </p>
            </div>
          </div>
          <div className="text-end">
            <span className="inline-block px-3 py-1 rounded-full text-xs font-bold bg-solar-teal/20 text-solar-teal border border-solar-teal/40 print:border-black print:text-black">
              Formal Inspection Record
            </span>
          </div>
        </div>

        {/* Section 1: Asset & Inspector Metadata */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 p-5 rounded-2xl bg-solar-navy-deep/80 border border-solar-navy-border/70 print:bg-gray-50 print:border-gray-300 text-xs">
          <div className="space-y-2">
            <h3 className="font-bold text-white print:text-black uppercase tracking-wider text-[11px] flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-solar-teal print:text-black" />
              <span>Solar Asset Specification</span>
            </h3>
            <div className="space-y-1 font-mono text-[11px]">
              <p><span className="text-slate-400 print:text-gray-600">Module Code:</span> <span className="font-bold text-white print:text-black">{report.panel.panelCode}</span></p>
              <p><span className="text-slate-400 print:text-gray-600">Manufacturer:</span> <span className="text-white print:text-black">{report.panel.manufacturer}</span></p>
              <p><span className="text-slate-400 print:text-gray-600">Model:</span> <span className="text-white print:text-black">{report.panel.modelNumber}</span></p>
              <p><span className="text-slate-400 print:text-gray-600">STC Power:</span> <span className="text-solar-teal print:text-black font-bold" dir="ltr">{report.panel.ratedPowerWatts} W</span></p>
              <p><span className="text-slate-400 print:text-gray-600">Area:</span> <span className="text-white print:text-black" dir="ltr">{report.panel.surfaceAreaM2} m²</span></p>
            </div>
          </div>

          <div className="space-y-2">
            <h3 className="font-bold text-white print:text-black uppercase tracking-wider text-[11px] flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-solar-amber print:text-black" />
              <span>Field Location & Survey Context</span>
            </h3>
            <div className="space-y-1 font-mono text-[11px]">
              <p><span className="text-slate-400 print:text-gray-600">Array Site:</span> <span className="font-bold text-white print:text-black">{report.site.name}</span></p>
              <p><span className="text-slate-400 print:text-gray-600">Location:</span> <span className="text-white print:text-black">{report.site.location}</span></p>
              <p><span className="text-slate-400 print:text-gray-600">Site Capacity:</span> <span className="text-white print:text-black" dir="ltr">
                {report.site.capacityKw >= 1000
                  ? `${(report.site.capacityKw / 1000).toLocaleString(undefined, { maximumFractionDigits: 2 })} MW`
                  : `${report.site.capacityKw.toLocaleString()} kW`}
              </span></p>
              <p><span className="text-slate-400 print:text-gray-600">Lead Inspector:</span> <span className="text-white print:text-black">{report.inspector}</span></p>
            </div>
          </div>
        </div>

        {/* Section 2: AI Computer Vision Diagnostic */}
        <div className="space-y-4">
          <h3 className="font-bold text-white print:text-black text-sm uppercase tracking-wider flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-solar-teal print:text-black" />
            <span>AI Computer Vision Inference Results</span>
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-4 rounded-xl bg-solar-navy-deep border border-solar-navy-border print:bg-gray-100 print:border-gray-300">
              <span className="text-[10px] text-slate-400 print:text-gray-600 uppercase font-semibold">Predicted Condition</span>
              <p className="text-xl font-extrabold text-solar-teal print:text-black mt-1">
                {report.aiInspection.predictedClass}
              </p>
              <p className="text-[10px] text-slate-400 print:text-gray-600 mt-1" dir="ltr">
                6-Class Standard Taxonomy
              </p>
            </div>

            <div className="p-4 rounded-xl bg-solar-navy-deep border border-solar-navy-border print:bg-gray-100 print:border-gray-300">
              <span className="text-[10px] text-slate-400 print:text-gray-600 uppercase font-semibold">Classification Confidence</span>
              <p className="text-xl font-extrabold text-white print:text-black mt-1 font-mono">
                <span dir="ltr" className="inline-block">{report.aiInspection.confidencePercent}%</span>
              </p>
              <p className="text-[10px] text-slate-400 print:text-gray-600 mt-1">Softmax Distribution</p>
            </div>

            <div className="p-4 rounded-xl bg-solar-navy-deep border border-solar-navy-border print:bg-gray-100 print:border-gray-300">
              <span className="text-[10px] text-slate-400 print:text-gray-600 uppercase font-semibold">Model Architecture</span>
              <p className="text-sm font-bold text-white print:text-black mt-1 break-words">
                {report.aiInspection.modelName}
              </p>
              <p className="text-[10px] text-solar-amber print:text-gray-600 mt-1 font-mono">
                {report.aiInspection.statusNote}
              </p>
            </div>
          </div>
        </div>

        {/* Section 2b: The photograph the report is about */}
        {photoUrl && (
          <div className="space-y-3">
            <h3 className="font-bold text-white print:text-black text-sm uppercase tracking-wider">
              Inspection photograph
            </h3>
            <img
              src={photoUrl}
              alt="Inspection photograph"
              className="w-full max-h-[420px] object-contain rounded-xl border border-solar-navy-border print:border-gray-300 bg-solar-navy-deep print:bg-white"
            />
          </div>
        )}

        {/* Section 3: Coupled Physical Telemetry */}
        {report.physicalTelemetry && (
          <div className="space-y-4">
            <h3 className="font-bold text-white print:text-black text-sm uppercase tracking-wider flex items-center gap-2">
              <Calculator className="w-4 h-4 text-solar-amber print:text-black" />
              <span>Coupled Physical Telemetry & Calculations</span>
            </h3>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono">
              <div className="p-3 rounded-lg bg-solar-navy-deep border border-solar-navy-border print:bg-gray-50 print:border-gray-300">
                <span className="text-[10px] text-slate-400 print:text-gray-600">Voltage (V)</span>
                <p className="text-white print:text-black font-bold text-sm mt-0.5"><span dir="ltr" className="inline-block">{report.physicalTelemetry.voltageVolts} V</span></p>
              </div>
              <div className="p-3 rounded-lg bg-solar-navy-deep border border-solar-navy-border print:bg-gray-50 print:border-gray-300">
                <span className="text-[10px] text-slate-400 print:text-gray-600">Current (I)</span>
                <p className="text-white print:text-black font-bold text-sm mt-0.5"><span dir="ltr" className="inline-block">{report.physicalTelemetry.currentAmperes} A</span></p>
              </div>
              <div className="p-3 rounded-lg bg-solar-navy-deep border border-solar-navy-border print:bg-gray-50 print:border-gray-300">
                <span className="text-[10px] text-slate-400 print:text-gray-600">Irradiance (G)</span>
                <p className="text-white print:text-black font-bold text-sm mt-0.5"><span dir="ltr" className="inline-block">{report.physicalTelemetry.irradianceWm2} W/m²</span></p>
              </div>
              <div className="p-3 rounded-lg bg-solar-navy-deep border border-solar-navy-border print:bg-gray-50 print:border-gray-300">
                <span className="text-[10px] text-slate-400 print:text-gray-600">Conversion (η)</span>
                <p
                  className={`font-bold text-sm mt-0.5 ${
                    report.physicalTelemetry.efficiencyAboveModule ? 'text-rose-400 print:text-red-700' : 'text-solar-teal print:text-black'
                  }`}
                >
                  <span dir="ltr" className="inline-block">{report.physicalTelemetry.conversionEfficiencyPercent}%</span>
                </p>
              </div>
              <div className="p-3 rounded-lg bg-solar-navy-deep border border-solar-navy-border print:bg-gray-50 print:border-gray-300">
                <span className="text-[10px] text-slate-400 print:text-gray-600">Ambient (T)</span>
                <p className="text-white print:text-black font-bold text-sm mt-0.5">
                  <span dir="ltr" className="inline-block">{report.physicalTelemetry.ambientTempC} °C</span>
                  {report.physicalTelemetry.ambientTempIsDefault && (
                    <span className="ms-1 text-[10px] font-sans text-slate-400 print:text-gray-600">(app default)</span>
                  )}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-solar-navy-deep border border-solar-navy-border print:bg-gray-50 print:border-gray-300">
                <span className="text-[10px] text-slate-400 print:text-gray-600">Expected (datasheet)</span>
                <p className="text-white print:text-black font-bold text-sm mt-0.5">
                  <span dir="ltr" className="inline-block">
                    {typeof report.physicalTelemetry.expectedPowerWatts === 'number'
                      ? `${report.physicalTelemetry.expectedPowerWatts} W`
                      : '—'}
                  </span>
                </p>
              </div>
              <div className="p-3 rounded-lg bg-solar-navy-deep border border-solar-navy-border print:bg-gray-50 print:border-gray-300">
                <span className="text-[10px] text-slate-400 print:text-gray-600">Performance ratio</span>
                <p
                  className={`font-bold text-sm mt-0.5 ${
                    report.physicalTelemetry.prAboveRange ? 'text-rose-400 print:text-red-700' : 'text-white print:text-black'
                  }`}
                >
                  <span dir="ltr" className="inline-block">
                    {typeof report.physicalTelemetry.performanceRatio === 'number'
                      ? report.physicalTelemetry.performanceRatio.toFixed(3)
                      : '—'}
                  </span>
                </p>
              </div>
              <div className="p-3 rounded-lg bg-solar-navy-deep border border-solar-navy-border print:bg-gray-50 print:border-gray-300">
                <span className="text-[10px] text-slate-400 print:text-gray-600">Module efficiency</span>
                <p className="text-white print:text-black font-bold text-sm mt-0.5">
                  <span dir="ltr" className="inline-block">
                    {typeof report.physicalTelemetry.moduleEfficiencyPercent === 'number'
                      ? `${report.physicalTelemetry.moduleEfficiencyPercent}%`
                      : '—'}
                  </span>
                </p>
              </div>
            </div>

            {(report.physicalTelemetry.prAboveRange || report.physicalTelemetry.efficiencyAboveModule) && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/40 text-rose-200 print:bg-red-50 print:text-red-800 print:border-red-400 text-[11px] leading-relaxed flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  These measurements do not agree with this module:{' '}
                  {report.physicalTelemetry.prAboveRange &&
                    `measured ${report.physicalTelemetry.electricalPowerWatts} W against ${report.physicalTelemetry.expectedPowerWatts} W expected (ratio ${report.physicalTelemetry.performanceRatio}). `}
                  {report.physicalTelemetry.efficiencyAboveModule &&
                    `${report.physicalTelemetry.conversionEfficiencyPercent}% conversion efficiency is above the module's own ${report.physicalTelemetry.moduleEfficiencyPercent}%. `}
                  One of the inputs is wrong: re-measure before this record supports any warranty claim.
                </span>
              </div>
            )}
          </div>
        )}

        {/* Section 4: Engineering Recommendations */}
        <div className="space-y-3">
          <h3 className="font-bold text-white print:text-black text-sm uppercase tracking-wider">
            Required Engineering Actions & Follow-Up
          </h3>
          <ul className="space-y-2 text-xs text-slate-300 print:text-black">
            {report.recommendations.map((rec: string, idx: number) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="text-solar-teal print:text-black font-bold">[{idx + 1}]</span>
                <span>{rec}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Section 5: Legal & Scientific Disclaimer */}
        <div className="p-4 rounded-xl bg-solar-navy-deep/90 border border-solar-navy-border text-[11px] leading-relaxed text-slate-400 print:bg-gray-100 print:text-gray-700 print:border-gray-400 flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-solar-amber shrink-0 mt-0.5" />
          <p>{report.disclaimer}</p>
        </div>

        {/* Signature Line */}
        <div className="pt-6 border-t border-solar-navy-border/60 print:border-black flex justify-between items-end text-xs text-slate-400 print:text-black font-mono">
          <div>
            <p>Verification Signature: _______________________</p>
            <p className="mt-1">Hady Sleam / SolarMind</p>
          </div>
          <div>
            <p>SolarMind AI v1.0.0 Monorepo</p>
          </div>
        </div>
      </div>
    </div>
  );
};
