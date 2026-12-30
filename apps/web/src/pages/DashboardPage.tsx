import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  LayoutDashboard,
  Layers,
  CheckCircle,
  AlertTriangle,
  Zap,
  Activity,
  ArrowRight,
  TrendingUp,
  Cpu,
  RefreshCw,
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
  PieChart,
  Pie,
} from 'recharts';
import { useLanguage } from '../context/LanguageContext';
import { api, OverviewData } from '../api/client';
import { MetricCard } from '../components/common/MetricCard';
import { DemoBadge } from '../components/common/DemoBadge';
import { formatDate } from '../lib/format';

const CLASS_COLORS: Record<string, string> = {
  Clean: '#10B981',
  'Bird-Drop': '#F59E0B',
  Dusty: '#D97706',
  'Snow-Covered': '#06B6D4',
  'Electrical-Damage': '#EF4444',
  'Physical-Damage': '#8B5CF6',
};

export const DashboardPage: React.FC = () => {
  const { t, locale, isRtl } = useLanguage();
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);

  const loadOverview = async () => {
    setLoading(true);
    const result = await api.getOverview();
    setData(result);
    setLoading(false);
  };

  useEffect(() => {
    loadOverview();
  }, []);

  if (loading || !data) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <div className="flex items-center gap-3 text-solar-teal">
          <RefreshCw className="w-6 h-6 animate-spin" />
          <span className="font-semibold">{t('loading')}</span>
        </div>
      </div>
    );
  }

  const chartData = Object.entries(data.classDistribution).map(([name, count]) => ({
    name,
    count,
  }));

  // What the figures on this page are made of. The API says so itself: a fleet holding any
  // demonstration prediction is a demo fleet, and a measured one is labelled as measured
  // rather than carrying a demo tag over real numbers.
  const demo = data.systemStatus.isDemoMode;
  // Nothing measured yet: the counters are honest zeros, and a "measured" tag on a zero
  // reads as noise. The tag appears with the first real reading.
  const hasData = data.completedInspections > 0 || data.registeredPanels > 0;
  const countBadge = hasData ? (demo ? 'demo' : 'measured') : undefined;
  const readingBadge = hasData ? (demo ? 'simulated' : 'measured') : undefined;

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-solar-navy-border/80">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              {t('dashTitle')}
            </h1>
            {hasData && <DemoBadge type={data.systemStatus.isDemoMode ? 'demo' : 'measured'} />}
          </div>
          <p className="text-sm text-slate-400 mt-1 max-w-2xl">{t('dashSubtitle')}</p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={loadOverview}
            className="p-2 rounded-lg bg-solar-navy-light text-slate-300 hover:text-white border border-solar-navy-border transition-colors"
            title={t('dashRefresh')}
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          <Link
            to="/studio"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-solar-teal hover:bg-solar-teal-hover text-white text-xs font-bold shadow-glow transition-all"
          >
            <span>{t('runInference')}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {/* KPI Cards Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          title={t('statRegisteredPanels')}
          value={data.registeredPanels}
          subtitle={t('dashSubPanels')}
          icon={<Layers className="w-5 h-5" />}
          badge={countBadge}
        />
        <MetricCard
          title={t('statCompletedInspections')}
          value={data.completedInspections}
          subtitle={t('dashSubInspections')}
          icon={<CheckCircle className="w-5 h-5" />}
          badge={countBadge}
        />
        <MetricCard
          title={t('statAvgEfficiency')}
          value={data.averageEfficiencyPercent}
          unit="%"
          subtitle={t('dashSubEfficiency')}
          icon={<TrendingUp className="w-5 h-5" />}
          badge={readingBadge}
        />
        <MetricCard
          title={t('statMonitoredPower')}
          value={data.totalMonitoredPowerKw}
          unit="kW"
          subtitle={t('dashSubPower')}
          icon={<Zap className="w-5 h-5 text-solar-amber" />}
          badge={readingBadge}
        />
      </div>

      {/* Analytics Charts & Status Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Class Distribution Bar Chart (2 cols) */}
        <div className="lg:col-span-2 glass-panel rounded-2xl p-6 border border-solar-navy-border space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-bold text-white text-base">{t('defectDistribution')}</h3>
              <p className="text-xs text-slate-400 mt-0.5">
                {t('dashChartSub')}
              </p>
            </div>
            {data.completedInspections > 0 && <DemoBadge type={countBadge} />}
          </div>

          {data.completedInspections === 0 ? (
            // The first screen a new customer sees. Four zeros and an empty chart read as a
            // broken product; one sentence and one button read as a product waiting for its
            // first inspection.
            <div className="h-64 w-full flex flex-col items-center justify-center text-center gap-3 rounded-xl border border-dashed border-solar-navy-border">
              <Camera className="w-8 h-8 text-solar-teal/70" />
              <p className="text-sm font-semibold text-white">{t('emptyChartTitle')}</p>
              <p className="text-xs text-slate-400 max-w-sm">{t('emptyChartBody')}</p>
              <Link
                to="/studio"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-solar-teal hover:bg-solar-teal-hover text-white text-xs font-bold shadow-glow transition-all"
              >
                <span>{t('emptyChartCta')}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          ) : (
          <div className="h-64 w-full pt-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 20 }}>
                <XAxis
                  dataKey="name"
                  tick={{ fill: '#94A3B8', fontSize: 11 }}
                  interval={0}
                  angle={-15}
                  textAnchor="end"
                />
                <YAxis tick={{ fill: '#94A3B8', fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#092328',
                    borderColor: '#174852',
                    borderRadius: '8px',
                    color: '#FFF',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                  {chartData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={CLASS_COLORS[entry.name] || '#1AAE9F'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          )}
        </div>

        {/* System & Model Health Summary (1 col) */}
        <div className="glass-panel rounded-2xl p-6 border border-solar-navy-border space-y-5">
          <h3 className="font-bold text-white text-base">{t('systemHealthTitle')}</h3>

          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between p-3 rounded-xl bg-solar-navy-deep border border-solar-navy-border">
              <span className="text-slate-300">{t('dashAiService')}</span>
              <span className="inline-flex items-center gap-1.5 text-emerald-400 font-semibold">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                {data.systemStatus.aiServiceOnline ? t('dashAiOnline') : t('dashAiOffline')}
              </span>
            </div>

            <div className="flex items-center justify-between p-3 rounded-xl bg-solar-navy-deep border border-solar-navy-border">
              <span className="text-slate-300">{t('dashDatabase')}</span>
              <span className="text-solar-teal font-semibold font-mono">PostgreSQL / Prisma</span>
            </div>

            <div className="flex items-center justify-between p-3 rounded-xl bg-solar-navy-deep border border-solar-navy-border">
              <span className="text-slate-300">{t('dashArchitecture')}</span>
              <span className="text-white font-semibold">MobileNetV3-Small (ONNX, fine-tuned)</span>
            </div>

            <div className="p-3.5 rounded-xl bg-solar-amber/10 border border-solar-amber/30 text-solar-amber space-y-1">
              <p className="font-bold flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4" />
                <span>{t('dashDemoTitle')}</span>
              </p>
              <p className="text-[11px] leading-relaxed text-slate-300">
                {t('dashDemoBodyA')}{' '}
                <span dir="ltr" className="font-mono text-[10px] text-solar-amber/90">
                  services/ai-physics/weights/
                </span>
                {t('dashDemoBodyB')}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Recent Inspections Table */}
      <div className="glass-panel rounded-2xl p-6 border border-solar-navy-border space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-bold text-white text-base">{t('recentInspections')}</h3>
            <p className="text-xs text-slate-400 mt-0.5">
              {t('dashLogSub')}
            </p>
          </div>
          <Link to="/reports" className="text-xs font-semibold text-solar-teal hover:underline">
            {t('dashViewReports')}
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-start">
            <thead className="text-[11px] uppercase tracking-wider text-slate-400 bg-solar-navy-deep/60 border-b border-solar-navy-border">
              <tr>
                <th className="px-4 py-3">{t('colModuleCode')}</th>
                <th className="px-4 py-3">{t('colSite')}</th>
                <th className="px-4 py-3">{t('colPredicted')}</th>
                <th className="px-4 py-3">{t('colConfidence')}</th>
                <th className="px-4 py-3">{t('colReview')}</th>
                <th className="px-4 py-3">{t('colDate')}</th>
                <th className="px-4 py-3 text-end">{t('colActions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-solar-navy-border/40">
              {data.recentInspections.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                    <p className="text-sm font-semibold text-white">{t('emptyReportsTitle')}</p>
                    <p className="text-xs mt-1 max-w-md mx-auto">{t('emptyReportsBody')}</p>
                    <Link
                      to="/studio"
                      className="inline-flex items-center gap-1.5 mt-3 px-3 py-1.5 rounded-lg bg-solar-teal text-white text-[11px] font-bold"
                    >
                      <span>{t('newInspection')}</span>
                    </Link>
                  </td>
                </tr>
              )}
              {data.recentInspections.map(ins => (
                <tr key={ins.id} className="hover:bg-solar-navy-light/40 transition-colors">
                  <td className="px-4 py-3.5 font-bold font-mono text-white">{ins.panelCode}</td>
                  <td className="px-4 py-3.5 text-slate-300">{ins.siteName}</td>
                  <td className="px-4 py-3.5">
                    <span
                      className="inline-flex items-center gap-1.5 font-semibold px-2 py-0.5 rounded-full text-[11px]"
                      style={{
                        backgroundColor: `${CLASS_COLORS[ins.predictedClass] || '#1AAE9F'}20`,
                        color: CLASS_COLORS[ins.predictedClass] || '#1AAE9F',
                      }}
                    >
                      {ins.predictedClass}
                    </span>
                  </td>
                  <td className="px-4 py-3.5 font-mono text-slate-300">
                    {(ins.confidence * 100).toFixed(1)}%
                  </td>
                  <td className="px-4 py-3.5">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                        ins.status === 'COMPLETED'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : ins.status === 'FLAGGED'
                          ? 'bg-rose-500/20 text-rose-300'
                          : 'bg-amber-500/20 text-amber-300'
                      }`}
                    >
                      {ins.status}
                    </span>
                  </td>
                  <td className="px-4 py-3.5 text-slate-400">
                    {formatDate(ins.inspectionDate)}
                  </td>
                  <td className="px-4 py-3.5 text-end">
                    <Link
                      to={`/reports/${ins.id}`}
                      className="text-solar-teal hover:underline font-semibold"
                    >
                      Report →
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
