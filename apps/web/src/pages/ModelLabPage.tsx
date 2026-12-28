import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Cpu,
  BarChart2,
  FileCode,
  ExternalLink,
  ShieldAlert,
  CheckCircle2,
  AlertTriangle,
  Info,
  Layers,
  ArrowRight,
  Camera,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from 'recharts';
import { useLanguage } from '../context/LanguageContext';
import { api, ModelBenchmark, ModelMetricsState, CrossDatasetResult } from '../api/client';
import { DemoBadge } from '../components/common/DemoBadge';

/**
 * From services/ai-physics/weights/model_card.json (v3): 74.4% on the 117 unique images of a source
 * the model never saw in any form. Only used when the API does not send the cross-dataset block.
 */
const CROSS_DATASET_FROM_MODEL_CARD: CrossDatasetResult = { accuracy: 74.4, samples: 117, macroF1: 60.6 };

const crossDatasetFor = (m: ModelBenchmark): CrossDatasetResult | null => {
  if (m.evaluationSource !== 'MEASURED_HELD_OUT_TEST') return null;
  return m.crossDataset ?? CROSS_DATASET_FROM_MODEL_CARD;
};

export const ModelLabPage: React.FC = () => {
  const { t, isRtl } = useLanguage();
  const [models, setModels] = useState<ModelBenchmark[]>([]);
  const [loading, setLoading] = useState(true);
  const [metricsState, setMetricsState] = useState<ModelMetricsState>('available');
  const [selectedModel, setSelectedModel] = useState<ModelBenchmark | null>(null);

  useEffect(() => {
    api.getModels().then(({ models: data, state }) => {
      setMetricsState(state);
      setModels(data);
      if (data.length > 0) {
        setSelectedModel(data[0]);
      }
      setLoading(false);
    });
  }, []);

  const deployed = models.find(m => m.evaluationSource === 'MEASURED_HELD_OUT_TEST') ?? null;

  const chartData = models.map(m => ({
    name: m.name.replace('Fine-Tuned ', '').replace('Tuned ', ''),
    accuracy: m.reportedValAccuracy,
    key: m.key,
    source: m.evaluationSource,
  }));

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="pb-4 border-b border-solar-navy-border/80">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
          {t('modelLabTitle')}
        </h1>
        <p className="text-sm text-slate-400 mt-1 max-w-3xl">{t('modelLabSubtitle')}</p>
      </div>

      {/* Metrics unavailable: never let published third-party figures stand in for ours */}
      {metricsState !== 'available' && (
        <div className="p-4 rounded-2xl bg-solar-amber/10 border border-solar-amber/40 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-solar-amber shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-bold text-white text-sm">Model metrics unavailable right now</p>
            <p className="text-xs text-slate-300 leading-relaxed max-w-3xl">
              {metricsState === 'service_unavailable'
                ? 'The AI service is waking up, so the deployed classifier has no measured numbers to show at this moment. Reload in a minute and the held-out test accuracy appears here.'
                : 'The AI service did not answer, so the deployed classifier has no measured numbers to show right now. The entries below are published third-party results on similar data, not measurements of this deployment.'}
            </p>
          </div>
        </div>
      )}

      {/* Dataset Context Banner */}
      <div className="p-4 rounded-2xl bg-solar-navy-card border border-solar-navy-border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="font-bold text-white text-sm">Evaluation Dataset:</span>
            <span className="text-solar-teal text-xs font-semibold">
              Solar Panel Images Clean and Faulty Images (Kaggle)
            </span>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed max-w-2xl">
            {t('benchmarkNote')}
          </p>
        </div>
        <a
          href="https://www.kaggle.com/code/alasaar/notebook6e9dbe5991"
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-solar-teal/15 text-solar-teal hover:bg-solar-teal/25 border border-solar-teal/30 text-xs font-bold transition-colors shrink-0"
        >
          <FileCode className="w-3.5 h-3.5" />
          <span>Open Kaggle Research Code</span>
          <ExternalLink className="w-3 h-3" />
        </a>
      </div>

      {/* Accuracy Comparison Bar Chart — only with the deployed model's own measurement */}
      {deployed && (
      <div className="glass-panel rounded-2xl p-6 border border-solar-navy-border space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-bold text-white text-base">Reported Validation Accuracy Comparison</h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Empirical validation split performance across deep learning, ensemble, and classical ML baselines
            </p>
          </div>
          <DemoBadge type="verified" />
        </div>

        <div className="h-72 w-full pt-4">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 10, right: 10, left: -10, bottom: 25 }}>
              <XAxis
                dataKey="name"
                tick={{ fill: '#94A3B8', fontSize: 11 }}
                interval={0}
                angle={-12}
                textAnchor="end"
              />
              <YAxis
                domain={[0, 100]}
                tick={{ fill: '#94A3B8', fontSize: 11 }}
                unit="%"
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#092328',
                  borderColor: '#174852',
                  borderRadius: '8px',
                  color: '#FFF',
                  fontSize: '12px',
                }}
                formatter={(val: any, _name: any, item: any) => [
                  `${val}%`,
                  item?.payload?.source === 'EXTERNAL_LITERATURE'
                    ? 'Accuracy — published third-party result'
                    : 'Accuracy — held-out test, this deployment',
                ]}
              />
              <Bar dataKey="accuracy" radius={[6, 6, 0, 0]}>
                {chartData.map((entry, index) => (
                  <Cell
                    key={`cell-${index}`}
                    fill={
                      entry.accuracy > 90
                        ? '#1AAE9F'
                        : entry.accuracy > 80
                        ? '#06B6D4'
                        : entry.accuracy > 65
                        ? '#F59E0B'
                        : '#EF4444'
                    }
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
      )}

      {/* Model Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {models.map(m => {
          const isSelected = selectedModel?.key === m.key;
          return (
            <div
              key={m.key}
              onClick={() => setSelectedModel(m)}
              className={`glass-panel rounded-2xl p-5 border transition-all cursor-pointer ${
                isSelected
                  ? 'border-solar-teal shadow-glow bg-solar-teal/5'
                  : 'border-solar-navy-border hover:border-solar-teal/40'
              }`}
            >
              <div className="flex items-start justify-between pb-3 border-b border-solar-navy-border/60">
                <div>
                  <h4 className="font-bold text-white text-base leading-snug">{m.name}</h4>
                  <p className="text-[11px] font-mono text-solar-teal mt-0.5">{m.architecture}</p>
                </div>
                <div className="text-end">
                  <span className="text-lg font-extrabold text-white font-mono">
                    {m.reportedValAccuracy}%
                  </span>
                  <p className="text-[9px] text-slate-400">{m.evaluationSource === 'EXTERNAL_LITERATURE' ? 'published' : 'held-out test'}</p>
                  {crossDatasetFor(m) && (
                    <p className="text-[9px] text-slate-400">
                      {crossDatasetFor(m)!.accuracy}% cross-dataset
                    </p>
                  )}
                </div>
              </div>

              {crossDatasetFor(m) && (
                <p className="mt-3 text-[10px] text-slate-300 leading-relaxed">
                  <span className="text-solar-teal font-semibold">Measured: </span>
                  {Number(m.measuredTestAccuracy ?? m.reportedValAccuracy).toFixed(1)}% held-out test
                  {m.measuredTestSamples ? ` (${m.measuredTestSamples.toLocaleString('en-US')} images)` : ''}
                  {' \u00b7 '}
                  {crossDatasetFor(m)!.accuracy}% on{' '}
                  {crossDatasetFor(m)!.samples ? crossDatasetFor(m)!.samples!.toLocaleString('en-US') : 'a source of'}{' '}
                  images from a source the model never saw in training
                </p>
              )}

              <div className="mt-3 space-y-2 text-xs">
                <p className="text-slate-300 leading-relaxed text-[11px]">{m.description}</p>
                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-solar-navy-border/40 text-[10px]">
                  <div>
                    <span className="text-slate-400">Resolution:</span>
                    <p className="font-mono text-white">{m.inputResolution}</p>
                  </div>
                  <div>
                    <span className="text-slate-400">Weights File:</span>
                    <p className="font-mono text-slate-300 truncate">{m.weightsFile}</p>
                  </div>
                </div>

                <div className="pt-2 text-[10px]">
                  <span className="text-solar-teal font-semibold">Strengths: </span>
                  <span className="text-slate-300">{m.strengths}</span>
                </div>
                <div className="text-[10px]">
                  <span className="text-solar-amber font-semibold">Limitations: </span>
                  <span className="text-slate-400">{m.limitations}</span>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-solar-navy-border/60 flex items-center justify-between text-[11px]">
                <span className="text-slate-400">Runtime Status:</span>
                <span
                  className={`font-semibold px-2 py-0.5 rounded ${
                    m.weightsPresent
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-solar-amber/20 text-solar-amber'
                  }`}
                >
                  {m.weightsPresent
                    ? 'Real ONNX model loaded'
                    : m.evaluationSource === 'EXTERNAL_LITERATURE'
                    ? 'Not deployed (external result)'
                    : 'Demo fallback (no model)'}
                </span>
              </div>

              <Link
                to={`/studio?model=${m.key}`}
                className="mt-3 inline-flex items-center gap-1.5 text-[11px] font-bold text-solar-teal hover:underline"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>{t('runWithModel')}</span>
                <ArrowRight className={`w-3 h-3 ${isRtl ? 'rotate-180' : ''}`} />
              </Link>
            </div>
          );
        })}
      </div>

      {/* Honest Scientific Evaluation Note */}
      <div className="p-4 rounded-2xl bg-solar-navy-card border border-solar-navy-border space-y-2 text-xs">
        <h4 className="font-bold text-white flex items-center gap-2">
          <Info className="w-4 h-4 text-solar-teal" />
          <span>Evaluation Metric Integrity Notice</span>
        </h4>
        <p className="text-slate-400 leading-relaxed">
          {deployed
            ? 'The deployed entry is the classifier actually serving predictions: a MobileNetV3-Small fine-tuned on the six classes and measured on a held-out test split that was never used for training or model selection, plus a cross-dataset run on a source the model never saw in any form. Entries marked "published" are third-party results from the original Kaggle study on the same dataset; they are context, not measurements of this deployment.'
            : 'The deployed classifier has no measured numbers to show right now because the AI service is not answering. Everything listed here is a published third-party result from the original Kaggle study on the same dataset: context, not measurements of this deployment.'}
        </p>
      </div>
    </div>
  );
};
