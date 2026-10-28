import React, { useState, useEffect, useRef } from 'react';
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
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { api } from '../api/client';
import { DemoBadge } from '../components/common/DemoBadge';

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

  // Form State
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [modelName, setModelName] = useState<string>('resnet50');
  const [panelId, setPanelId] = useState<string>('');
  const [notes, setNotes] = useState<string>('');

  // Optional Physical Sensors
  const [voltage, setVoltage] = useState<string>('41.2');
  const [current, setCurrent] = useState<string>('12.5');
  const [irradiance, setIrradiance] = useState<string>('1000');
  const [ambientTemp, setAmbientTemp] = useState<string>('28');

  // Available Panels
  const [panels, setPanels] = useState<any[]>([]);

  // Execution State
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<any | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api.getPanels().then(data => {
      setPanels(data);
      if (data.length > 0) {
        setPanelId(data[0].id);
      }
    });
  }, []);

  const handleFileSelect = (file: File) => {
    setErrorMsg(null);
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/bmp'].includes(file.type)) {
      setErrorMsg('Unsupported image format. Please select a JPEG, PNG, or WEBP image.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setErrorMsg('File size exceeds maximum limit of 10 MB.');
      return;
    }
    setSelectedFile(file);
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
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

      const res = await api.submitInspection(formData);
      setResult(res);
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
                    <div className="absolute top-2 right-2">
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
                  <option value="resnet50">Fine-Tuned ResNet-50 (91.38% Val Acc)</option>
                  <option value="ensemble">Soft Voting Ensemble (90.23% Val Acc)</option>
                  <option value="efficientnet_b0">EfficientNet-B0 (87.93% Val Acc)</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300">Target Panel Asset</label>
                <select
                  value={panelId}
                  onChange={e => setPanelId(e.target.value)}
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
                    className="w-full mt-1 bg-solar-navy-deep border border-solar-navy-border rounded-lg px-2.5 py-1.5 text-white focus:border-solar-teal text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-400">Current (A)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={current}
                    onChange={e => setCurrent(e.target.value)}
                    className="w-full mt-1 bg-solar-navy-deep border border-solar-navy-border rounded-lg px-2.5 py-1.5 text-white focus:border-solar-teal text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-400">Irradiance (W/m²)</label>
                  <input
                    type="number"
                    step="10"
                    value={irradiance}
                    onChange={e => setIrradiance(e.target.value)}
                    className="w-full mt-1 bg-solar-navy-deep border border-solar-navy-border rounded-lg px-2.5 py-1.5 text-white focus:border-solar-teal text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-400">Ambient T (°C)</label>
                  <input
                    type="number"
                    step="0.5"
                    value={ambientTemp}
                    onChange={e => setAmbientTemp(e.target.value)}
                    className="w-full mt-1 bg-solar-navy-deep border border-solar-navy-border rounded-lg px-2.5 py-1.5 text-white focus:border-solar-teal text-xs font-mono"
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
                    Model: {result.inspection?.prediction?.modelName || 'Fine-Tuned ResNet-50'}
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
    </div>
  );
};
