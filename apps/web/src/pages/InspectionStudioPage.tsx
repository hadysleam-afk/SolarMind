import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Camera,
  Upload,
  AlertCircle,
  CheckCircle2,
  Cpu,
  Calculator,
  RefreshCw,
  Zap,
  Info,
  ChevronRight,
  ShieldAlert,
  ArrowRight,
  FileText,
  History,
  User as UserIcon,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { api, InspectionHistoryItem } from '../api/client';
import { DemoBadge } from '../components/common/DemoBadge';
import { formatDateTime } from '../lib/format';
import { demoDailyLoss, DEMO_PANEL_WATTS, DEMO_SPECIFIC_YIELD } from '../lib/demoEconomics';
import { getInspectionDraft, setDraftImage, updateInspectionDraft } from '../lib/inspectionDraft';

const CLASS_COLORS: Record<string, string> = {
  Clean: '#10B981',
  'Bird-Drop': '#F59E0B',
  Dusty: '#D97706',
  'Snow-Covered': '#06B6D4',
  'Electrical-Damage': '#EF4444',
  'Physical-Damage': '#8B5CF6',
};

export const InspectionStudioPage: React.FC = () => {
  const { t, locale, isRtl } = useLanguage();
  const { isDemo } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  // Anything uploaded or typed here survives a trip to another section and back.
  const draft = getInspectionDraft();
  const restoredDraft = useRef(Boolean(draft.updatedAt));

  // Form State
  const [selectedFile, setSelectedFile] = useState<File | null>(draft.file);
  const [previewUrl, setPreviewUrl] = useState<string | null>(draft.previewUrl);
  const [modelName, setModelName] = useState<string>(draft.modelName);
  const [panelId, setPanelId] = useState<string>(draft.panelId);
  const [notes, setNotes] = useState<string>(draft.notes);

  // Optional Physical Sensors
  const [voltage, setVoltage] = useState<string>(draft.voltage);
  const [current, setCurrent] = useState<string>(draft.current);
  const [irradiance, setIrradiance] = useState<string>(draft.irradiance);
  const [ambientTemp, setAmbientTemp] = useState<string>(draft.ambientTemp);
  // The field starts on a value the app chose. Until the inspector edits it, whatever is in it
  // is an assumption, and the report has to be able to say so instead of printing it as a
  // measurement.
  const [ambientTouched, setAmbientTouched] = useState<boolean>(false);

  // Available Panels
  const [panels, setPanels] = useState<any[]>([]);
  /** Default sensor values for a module: its own rated points, not a made-up pair. */
  const applyPanelDefaults = (panel: any) => {
    if (!panel) return;
    if (panel.ratedVmp) setVoltage(String(panel.ratedVmp));
    if (panel.ratedImp) setCurrent(String(panel.ratedImp));
    setIrradiance('1000');
    setAmbientTemp('25');
  };


  // Execution State
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<any | null>(draft.result);
  const [resultOffline, setResultOffline] = useState(draft.resultOffline);
  const [resultDemo, setResultDemo] = useState(draft.resultDemo);
  // A visitor without an account gets one real run of the deployed model; nothing is stored.
  const [resultTrial, setResultTrial] = useState(draft.resultTrial);
  const [trialUsed, setTrialUsed] = useState(false);
  // The demo's money figure is only as good as the price the visitor types, so it is editable.
  const [demoPrice, setDemoPrice] = useState('0.05');
  const [demoCurrency, setDemoCurrency] = useState('USD');
  const [prefillNote, setPrefillNote] = useState<string | null>(null);

  // The signed-in user's own past readings, so the studio is not a dead end.
  const [history, setHistory] = useState<InspectionHistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadHistory = useCallback(async () => {
    // A visitor without an account has no stored readings, so there is nothing to ask for.
    if (isDemo) {
      setHistory([]);
      setHistoryError(null);
      setHistoryLoading(false);
      return;
    }
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const data = await api.getInspections({ mine: !isDemo, limit: 5 });
      setHistory(data.inspections);
    } catch (err: any) {
      setHistory([]);
      setHistoryError(err?.message || 'Could not load your readings.');
    } finally {
      setHistoryLoading(false);
    }
  }, [isDemo]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  // Values handed over from another screen (Physics Lab, asset fleet, model lab).
  useEffect(() => {
    const v = searchParams.get('voltage');
    const i = searchParams.get('current');
    const g = searchParams.get('irradiance');
    const amb = searchParams.get('ambient');
    const model = searchParams.get('model');
    const requestedPanel = searchParams.get('panelId');

    if (v) setVoltage(v);
    if (i) setCurrent(i);
    if (g) setIrradiance(g);
    if (amb) setAmbientTemp(amb);
    if (model) setModelName(model);
    if (requestedPanel) setPanelId(requestedPanel);

    if (v || i || g || amb) {
      setPrefillNote(t('prefilledFromPhysics'));
    } else if (requestedPanel) {
      setPrefillNote(t('prefilledFromAssets'));
    }
  }, [searchParams, t]);

  useEffect(() => {
    api.getPanels().then(data => {
      setPanels(data);
      const requestedPanel = searchParams.get('panelId') || draft.panelId;
      const chosen = requestedPanel && data.some((p: any) => p.id === requestedPanel) ? requestedPanel : data[0]?.id;
      if (chosen) {
        setPanelId(chosen);
        // A restored draft keeps the readings the visitor was working with; only a fresh
        // studio takes the module's own data sheet values.
        if (!restoredDraft.current && !searchParams.get('voltage') && !searchParams.get('current')) {
          applyPanelDefaults(data.find((p: any) => p.id === chosen));
        }
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Mirror the draft into the store, so opening another section and coming back does not
  // throw the photo, the readings or the answer away.
  useEffect(() => {
    updateInspectionDraft({
      file: selectedFile,
      previewUrl,
      fileName: selectedFile?.name ?? null,
      panelId,
      modelName,
      notes,
      voltage,
      current,
      irradiance,
      ambientTemp,
      result,
      resultDemo,
      resultTrial,
      resultOffline,
    });
  }, [
    selectedFile,
    previewUrl,
    panelId,
    modelName,
    notes,
    voltage,
    current,
    irradiance,
    ambientTemp,
    result,
    resultDemo,
    resultTrial,
    resultOffline,
  ]);

  const activePanel = panels.find((p: any) => p.id === panelId);

  const handleFileSelect = (file: File) => {
    setErrorMsg(null);
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/bmp'].includes(file.type)) {
      setErrorMsg('Unsupported image format. Please select a JPEG, PNG, or WEBP image.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setErrorMsg('File size exceeds the 4 MB limit. A phone photo is usually under 4 MB; if not, resize it first.');
      return;
    }
    setSelectedFile(file);
    // The draft owns the preview URL, so the photo also stays on screen in other sections.
    setPreviewUrl(setDraftImage(file));
    setResult(null);
    setResultDemo(false);
    setResultOffline(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFileSelect(e.dataTransfer.files[0]);
    }
  };

  const handleExecuteInspection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      setErrorMsg('Please upload an inspection image before executing analysis.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      const formData = new FormData();
      formData.append('image', selectedFile);
      formData.append('panelId', panelId);
      formData.append('modelName', modelName);
      formData.append('notes', notes);

      if (voltage) formData.append('voltage', voltage);
      if (current) formData.append('current', current);
      if (irradiance) formData.append('irradiance', irradiance);
      if (ambientTemp) formData.append('ambientTemp', ambientTemp);
      formData.append('ambientTempAssumed', ambientTouched ? '0' : '1');

      if (isDemo) {
        // One real run of the deployed classifier on the visitor's own photo. The server
        // keeps nothing, so this answer never reaches a history or a report.
        setTrialUsed(false);
        try {
          const trial = await api.runTrialInspection(formData);
          const p = trial?.prediction || {};
          setResult({
            inspection: {
              id: null,
              status: 'TRIAL',
              inspectionDate: new Date().toISOString(),
              prediction: {
                predictedClass: p.predictedClass,
                confidence: p.confidence,
                probabilities: p.probabilities,
                modelName: p.modelName,
                modelArchitecture: p.modelArchitecture,
                isMock: p.isMock,
                statusNote: p.status,
                inferenceTimeMs: p.inferenceTimeMs,
              },
              measurement: null,
            },
          });
          setResultDemo(false);
          setResultTrial(true);
          setResultOffline(false);
        } catch (err: any) {
          setResult(null);
          setResultDemo(false);
          setResultTrial(false);
          if (err?.status === 429) {
            setTrialUsed(true);
          } else {
            setErrorMsg(err?.message || 'The model did not answer. Try again in a moment.');
          }
        }
        return;
      }

      const { data, offline } = await api.submitInspection(formData);
      setResult(data);
      setResultDemo(false);
      setResultOffline(offline);
      if (!offline) {
        loadHistory();
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Inspection analysis failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="pb-4 border-b border-solar-navy-border/80">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
          {t('studioTitle')}
        </h1>
        <p className="text-sm text-slate-400 mt-1 max-w-3xl">{t('studioSubtitle')}</p>
      </div>

      {prefillNote && (
        <div className="p-3 rounded-xl bg-solar-teal/10 border border-solar-teal/30 text-solar-teal text-[11px] flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{prefillNote}</span>
          </span>
          <button
            type="button"
            onClick={() => {
              setSearchParams(new URLSearchParams());
              setPrefillNote(null);
            }}
            className="text-[11px] font-semibold text-slate-300 hover:text-white"
          >
            {t('clearFilter')}
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Form: Upload & Controls (7 cols) */}
        <div className="lg:col-span-7 space-y-6">
          <form onSubmit={handleExecuteInspection} className="space-y-6">
            {/* Image Dropzone */}
            <div
              onDragOver={e => e.preventDefault()}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`glass-panel rounded-2xl p-6 border-2 border-dashed text-center cursor-pointer transition-all ${
                selectedFile
                  ? 'border-solar-teal/60 bg-solar-teal/5'
                  : 'border-solar-navy-border hover:border-solar-teal/40 hover:bg-solar-navy-light/40'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/bmp"
                className="hidden"
                onChange={e => e.target.files?.[0] && handleFileSelect(e.target.files[0])}
              />

              {previewUrl ? (
                <div className="space-y-3">
                  <div className="relative mx-auto max-h-64 rounded-xl overflow-hidden border border-solar-navy-border inline-block shadow-lg">
                    <img
                      src={previewUrl}
                      alt="Solar Panel Upload Preview"
                      className="max-h-64 w-auto object-contain mx-auto"
                    />
                    <div className="absolute top-2 end-2">
                      <span className="px-2 py-1 rounded bg-solar-navy-deep/80 text-[10px] text-white backdrop-blur">
                        Click to change image
                      </span>
                    </div>
                  </div>
                  <p className="text-xs font-mono text-solar-teal">{selectedFile?.name}</p>
                </div>
              ) : (
                <div className="py-8 space-y-3">
                  <div className="w-14 h-14 mx-auto rounded-2xl bg-solar-teal/10 text-solar-teal flex items-center justify-center border border-solar-teal/30">
                    <Upload className="w-6 h-6" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-white">{t('dropzoneTitle')}</p>
                    <p className="text-xs text-slate-400 mt-1">{t('dropzoneHint')}</p>
                  </div>
                </div>
              )}
            </div>

            {errorMsg && (
              <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Model Architecture & Target Asset Selection */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
                  <Cpu className="w-3.5 h-3.5 text-solar-teal" />
                  <span>{t('selectModel')}</span>
                </label>
                <select
                  value={modelName}
                  onChange={e => setModelName(e.target.value)}
                  className="w-full bg-solar-navy-card border border-solar-navy-border rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-solar-teal"
                >
                  <option value="default">SolarMind MobileNetV3-Small (deployed)</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300">Target Panel Asset</label>
                <select
                  value={panelId}
                  onChange={e => {
                    setPanelId(e.target.value);
                    applyPanelDefaults(panels.find((p: any) => p.id === e.target.value));
                  }}
                  className="w-full bg-solar-navy-card border border-solar-navy-border rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-solar-teal"
                >
                  {panels.map(p => (
                    <option key={p.id} value={p.id}>
                      {p.panelCode} ({p.manufacturer})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Optional Electrical Sensors */}
            <div className="glass-panel rounded-2xl p-4 border border-solar-navy-border space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-solar-navy-border/60">
                <span className="text-xs font-bold text-white flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-solar-amber" />
                  <span>{t('optionalTelemetry')}</span>
                </span>
                <span className="text-[10px] text-slate-400">Enables simultaneous physics calculations</span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <label className="text-[11px] text-slate-400">Voltage (V)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={voltage}
                    onChange={e => setVoltage(e.target.value)}
                    dir="ltr"
                    className="w-full mt-1 bg-solar-navy-deep border border-solar-navy-border rounded-lg px-2.5 py-1.5 text-white focus:border-solar-teal text-xs font-mono text-left"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-400">Current (A)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={current}
                    onChange={e => setCurrent(e.target.value)}
                    dir="ltr"
                    className="w-full mt-1 bg-solar-navy-deep border border-solar-navy-border rounded-lg px-2.5 py-1.5 text-white focus:border-solar-teal text-xs font-mono text-left"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-400">Irradiance (W/m²)</label>
                  <input
                    type="number"
                    step="10"
                    value={irradiance}
                    onChange={e => setIrradiance(e.target.value)}
                    dir="ltr"
                    className="w-full mt-1 bg-solar-navy-deep border border-solar-navy-border rounded-lg px-2.5 py-1.5 text-white focus:border-solar-teal text-xs font-mono text-left"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-400">Ambient T (°C)</label>
                  <input
                    type="number"
                    step="0.5"
                    value={ambientTemp}
                    onChange={e => {
                      setAmbientTemp(e.target.value);
                      setAmbientTouched(true);
                    }}
                    dir="ltr"
                    className="w-full mt-1 bg-solar-navy-deep border border-solar-navy-border rounded-lg px-2.5 py-1.5 text-white focus:border-solar-teal text-xs font-mono text-left"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300">Inspector Notes</label>
              <textarea
                rows={2}
                value={notes}
                onChange={e => setNotes(e.target.value)}
                placeholder="e.g. Visual survey after dust storm; localized shading observed on quadrant 2..."
                className="w-full bg-solar-navy-card border border-solar-navy-border rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-solar-teal"
              />
            </div>

            {/* Execute Button */}
            <button
              type="submit"
              disabled={isSubmitting || !selectedFile}
              className={`w-full py-3 rounded-xl font-bold text-sm shadow-glow flex items-center justify-center gap-2 transition-all ${
                isSubmitting || !selectedFile
                  ? 'bg-slate-700 text-slate-400 cursor-not-allowed'
                  : 'bg-solar-teal hover:bg-solar-teal-hover text-white transform hover:-translate-y-0.5'
              }`}
            >
              {isSubmitting ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>{t('analyzing')}</span>
                </>
              ) : (
                <>
                  <Camera className="w-4 h-4" />
                  <span>{t('runInference')}</span>
                </>
              )}
            </button>

            {/* A visitor gets one real run of the model: say so before they spend it. */}
            {isDemo && !trialUsed && (
              <p className="text-[11px] text-slate-400 text-center leading-relaxed">
                {t('trialHint')}
              </p>
            )}
            {isDemo && trialUsed && (
              <p className="text-[11px] text-solar-amber text-center leading-relaxed">
                {t('trialUsedNote')}
              </p>
            )}
          </form>
        </div>

        {/* Right Pane: Diagnostic Results & Probabilities (5 cols) */}
        <div className="lg:col-span-5 space-y-6">
          {result ? (
            <div className="glass-panel rounded-2xl p-6 border border-solar-navy-border space-y-6">
              <div className="flex items-center justify-between pb-3 border-b border-solar-navy-border">
                <div>
                  <h3 className="font-bold text-white text-base">{t('resultsTitle')}</h3>
                  <p className="text-[11px] text-slate-400">
                    Model: {result.inspection?.prediction?.modelName || 'SolarMind MobileNetV3-Small'}
                  </p>
                </div>
                <DemoBadge
                  type={result.inspection?.prediction?.isMock ? 'demo' : 'verified'}
                  size="sm"
                />
              </div>

              {/* Top Prediction Badge */}
              <div className="p-4 rounded-xl bg-solar-navy-deep border border-solar-navy-border space-y-2">
                <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                  {t('predictedCondition')}
                </span>
                <div className="flex items-baseline justify-between">
                  <h4
                    className="text-2xl font-extrabold"
                    style={{
                      color:
                        CLASS_COLORS[result.inspection?.prediction?.predictedClass] || '#1AAE9F',
                    }}
                  >
                    {result.inspection?.prediction?.predictedClass}
                  </h4>
                  <span className="font-mono text-sm text-slate-300 font-bold">
                    {((result.inspection?.prediction?.confidence || 0) * 100).toFixed(1)}%
                  </span>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  {result.inspection?.prediction?.statusNote ||
                    'Classification completed successfully.'}
                </p>
              </div>

              {resultOffline && (
                <div className="p-3 rounded-xl bg-solar-amber/10 border border-solar-amber/30 text-solar-amber text-[11px] flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{t('offlineResultNote')}</span>
                </div>
              )}

              {resultDemo && (
                <div className="p-3 rounded-xl bg-solar-amber/10 border border-solar-amber/30 text-solar-amber text-[11px] flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{t('demoResultNote')}</span>
                </div>
              )}

              {resultTrial && (
                <div className="p-3 rounded-xl bg-solar-teal/10 border border-solar-teal/30 text-solar-teal text-[11px] flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{t('trialResultNote')}</span>
                </div>
              )}

              {(resultDemo || resultTrial) &&
                (() => {
                  const cls = result.inspection?.prediction?.predictedClass || 'Dusty';
                  const loss = demoDailyLoss(cls, Number(demoPrice) || 0);
                  const symbol = demoCurrency === 'USD' ? '$' : `${demoCurrency} `;
                  // A clean module costs nothing to leave alone; three zeroes read as a broken card,
                  // so the clean case says so and shows what the same module would cost once dusty.
                  const dusty = demoDailyLoss('Dusty', Number(demoPrice) || 0);
                  return (
                    <div className="rounded-xl border border-solar-navy-border bg-solar-navy-deep p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <h5 className="text-[11px] font-bold text-white uppercase tracking-wider">
                          {t('demoMoneyTitle')}
                        </h5>
                        <DemoBadge type="demo" />
                      </div>
                      {loss.severity === 0 ? (
                        <div className="space-y-2">
                          <p className="text-sm font-bold text-emerald-400">{t('demoCleanNothing')}</p>
                          <p className="text-[11px] text-slate-400 leading-relaxed">
                            {t('demoCleanCompare')
                              .replace('{money}', `${symbol}${dusty.moneyPerPanelPerDay.toFixed(dusty.perPanelDecimals)}`)
                              .replace('{price}', `${demoPrice} ${demoCurrency}`)}
                          </p>
                        </div>
                      ) : (
                      <>
                      <div className="grid grid-cols-3 gap-3">
                        <div>
                          <p className="text-[10px] text-slate-400">{t('demoMoneyLostPerPanel')}</p>
                          <p className="text-base font-bold text-solar-amber">
                            {symbol}
                            {loss.moneyPerPanelPerDay.toFixed(loss.perPanelDecimals)}
                          </p>
                          <p className="text-[10px] text-slate-500">
                            {t('demoMoneyPerDay')} · {symbol}
                            {loss.moneyPerPanelPerYear.toFixed(2)} {t('demoMoneyPerYear')}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] text-slate-400">{t('demoMoneyPerThousand')}</p>
                          <p className="text-base font-bold text-solar-amber">
                            {symbol}
                            {loss.moneyPerThousandPerDay.toFixed(2)}
                          </p>
                          <p className="text-[10px] text-slate-500">{t('demoMoneyPerDay')}</p>
                        </div>
                        <div>
                          <p className="text-[10px] text-slate-400">{t('demoMoneyEnergy')}</p>
                          <p className="text-base font-bold text-white">{loss.kwhLostPerDay.toFixed(3)}</p>
                          <p className="text-[10px] text-slate-500">kWh</p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                        <span>{t('demoMoneyPriceLabel')}</span>
                        <input
                          value={demoPrice}
                          onChange={e => setDemoPrice(e.target.value)}
                          inputMode="decimal"
                          className="w-20 px-2 py-1 rounded-lg bg-solar-navy border border-solar-navy-border text-white text-xs"
                        />
                        <select
                          value={demoCurrency}
                          onChange={e => setDemoCurrency(e.target.value)}
                          className="px-2 py-1 rounded-lg bg-solar-navy border border-solar-navy-border text-white text-xs"
                        >
                          {['USD', 'EGP', 'SAR', 'AED'].map(c => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                        <span>per kWh</span>
                      </div>
                      <p className="text-[10px] text-slate-500 leading-relaxed">
                        {t('demoMoneyAssumption')
                          .replace('{watts}', String(DEMO_PANEL_WATTS))
                          .replace('{yield}', String(DEMO_SPECIFIC_YIELD))
                          .replace('{severity}', String(Math.round(loss.severity * 100)))}
                      </p>
                      </>
                      )}
                    </div>
                  );
                })()}

              {/* Chained navigation: the result is the start of the flow, not the end */}
              <div className="flex flex-wrap items-center gap-2">
                {!resultOffline && !resultDemo && result.inspection?.id && (
                  <Link
                    to={`/reports/${result.inspection.id}`}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-solar-teal hover:bg-solar-teal-hover text-white text-[11px] font-bold shadow-glow"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>{t('openFullReport')}</span>
                    <ArrowRight className={`w-3 h-3 ${isRtl ? 'rotate-180' : ''}`} />
                  </Link>
                )}
                <Link
                  to={`/physics?voltage=${voltage || 0}&current=${current || 0}&irradiance=${
                    irradiance || 0
                  }&ambient=${ambientTemp || 0}${panelId ? `&panelId=${panelId}` : ''}${
                    activePanel?.surfaceAreaM2 ? `&area=${activePanel.surfaceAreaM2}` : ''
                  }${activePanel?.tempCoeffPmax ? `&coeff=${activePanel.tempCoeffPmax}` : ''}`}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-solar-navy-light text-slate-200 hover:text-white border border-solar-navy-border text-[11px] font-semibold"
                >
                  <Calculator className="w-3.5 h-3.5 text-cyan-400" />
                  <span>{t('sendToPhysicsLab')}</span>
                </Link>
              </div>

              {/* Probability Breakdown for 6 Classes */}
              <div className="space-y-2.5">
                <h4 className="text-xs font-semibold text-slate-300 uppercase tracking-wide">
                  {t('probabilityDistribution')}
                </h4>
                {result.inspection?.prediction?.probabilities &&
                  Object.entries(result.inspection.prediction.probabilities).map(
                    ([className, score]: any) => {
                      const pct = Math.round(score * 1000) / 10;
                      return (
                        <div key={className} className="space-y-1">
                          <div className="flex justify-between text-xs">
                            <span className="text-slate-300">{className}</span>
                            <span className="font-mono text-slate-400">{pct}%</span>
                          </div>
                          <div className="h-2 w-full bg-solar-navy-deep rounded-full overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all duration-500"
                              style={{
                                width: `${pct}%`,
                                backgroundColor: CLASS_COLORS[className] || '#1AAE9F',
                              }}
                            />
                          </div>
                        </div>
                      );
                    }
                  )}
              </div>

              {/* Physical Telemetry if available */}
              {result.inspection?.measurement && (
                <div className="pt-4 border-t border-solar-navy-border space-y-3">
                  <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
                    <Calculator className="w-3.5 h-3.5 text-solar-teal" />
                    <span>Coupled Physical Telemetry</span>
                  </h4>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="p-2.5 rounded-lg bg-solar-navy-deep">
                      <p className="text-slate-400 text-[10px]">Power Output (P)</p>
                      <p className="text-white font-bold font-mono">
                        {result.inspection.measurement.electricalPower} W
                      </p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-solar-navy-deep">
                      <p className="text-slate-400 text-[10px]">Efficiency (η)</p>
                      <p className="text-solar-teal font-bold font-mono">
                        {result.inspection.measurement.efficiencyPercent}%
                      </p>
                    </div>
                  </div>
                  {/* Which module the efficiency was worked out against, so the physics lab
                      and the report can be checked against the same numbers. */}
                  {activePanel && typeof activePanel.surfaceAreaM2 === 'number' && (
                    <p className="text-[10px] text-slate-500 leading-relaxed" dir="ltr">
                      {t('telemetryModuleNote')}: {activePanel.panelCode} · {activePanel.surfaceAreaM2} m² · γ{' '}
                      {activePanel.tempCoeffPmax} %/°C
                    </p>
                  )}
                </div>
              )}

              {/* Disclaimer Notice */}
              <div className="p-3 rounded-xl bg-solar-amber/10 border border-solar-amber/20 text-solar-amber text-[11px] leading-relaxed flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{t('diagnosticDisclaimer')}</span>
              </div>
            </div>
          ) : (
            <div className="glass-panel rounded-2xl p-8 border border-solar-navy-border text-center space-y-4 min-h-[380px] flex flex-col items-center justify-center">
              <div className="w-12 h-12 rounded-2xl bg-solar-navy-light text-slate-400 flex items-center justify-center border border-solar-navy-border">
                <Camera className="w-6 h-6 text-solar-teal" />
              </div>
              <div className="max-w-xs space-y-1">
                <h4 className="text-sm font-bold text-white">Awaiting Inspection Input</h4>
                <p className="text-xs text-slate-400">
                  Select or upload an image and click Execute AI Inspection to run deep learning inference and coupled physics calculations.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Persisted history for the signed-in user */}
      <div className="glass-panel rounded-2xl p-6 border border-solar-navy-border space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-bold text-white text-base flex items-center gap-2">
            <History className="w-4 h-4 text-solar-teal" />
            <span>{t('recentReadings')}</span>
          </h3>
          <Link to="/reports" className="text-xs font-semibold text-solar-teal hover:underline inline-flex items-center gap-1">
            <span>{t('backToReports')}</span>
            <ArrowRight className={`w-3.5 h-3.5 ${isRtl ? 'rotate-180' : ''}`} />
          </Link>
        </div>

        {historyLoading && (
          <div className="flex items-center gap-2 text-xs text-slate-400 py-4">
            <RefreshCw className="w-3.5 h-3.5 animate-spin text-solar-teal" />
            <span>{t('loading')}</span>
          </div>
        )}

        {!historyLoading && historyError && (
          <div className="flex items-center justify-between gap-3 text-xs text-rose-300 py-2">
            <span className="inline-flex items-center gap-2">
              <AlertCircle className="w-3.5 h-3.5" />
              {historyError}
            </span>
            <button onClick={loadHistory} className="font-semibold underline">
              {t('retry')}
            </button>
          </div>
        )}

        {!historyLoading && !historyError && history.length === 0 && (
          <p className="text-xs text-slate-400 py-2">{t('noReadingsYet')}</p>
        )}

        {!historyLoading && !historyError && history.length > 0 && (
          <div className="divide-y divide-solar-navy-border/40">
            {history.map(item => (
              <Link
                key={item.id}
                to={`/reports/${item.id}`}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5 px-1 hover:bg-solar-navy-light/40 rounded-lg transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="font-mono text-xs font-bold text-white" dir="ltr">
                    {item.panel?.panelCode || '—'}
                  </span>
                  <span className="text-[11px] text-slate-400 truncate">
                    {item.panel?.site?.name || '—'}
                  </span>
                  {item.prediction && (
                    <span
                      className="text-[11px] font-semibold px-2 py-0.5 rounded-full"
                      style={{
                        backgroundColor: `${CLASS_COLORS[item.prediction.predictedClass] || '#1AAE9F'}20`,
                        color: CLASS_COLORS[item.prediction.predictedClass] || '#1AAE9F',
                      }}
                    >
                      {item.prediction.predictedClass}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-3 text-[11px] text-slate-400">
                  {item.user?.name && (
                    <span className="inline-flex items-center gap-1">
                      <UserIcon className="w-3 h-3" />
                      {item.user.name}
                    </span>
                  )}
                  <span className="font-mono" dir="ltr">
                    {formatDateTime(item.inspectionDate)}
                  </span>
                  <ArrowRight className={`w-3.5 h-3.5 text-solar-teal ${isRtl ? 'rotate-180' : ''}`} />
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
