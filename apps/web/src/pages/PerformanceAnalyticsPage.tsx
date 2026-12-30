import React, { useState, useEffect } from 'react';
import {
  LineChart as RechartsLineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Legend,
  AreaChart,
  Area,
} from 'recharts';
import {
  LineChart,
  Download,
  Calendar,
  Filter,
  Zap,
  Sun,
  Thermometer,
  RefreshCw,
  Info,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { api } from '../api/client';
import { DemoBadge } from '../components/common/DemoBadge';

const formatSampleTime = (value: string): string => {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return String(value);
  return parsed.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

export const PerformanceAnalyticsPage: React.FC = () => {
  const { t } = useLanguage();
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedMetric, setSelectedMetric] = useState<'power_irr' | 'eff_temp'>('power_irr');

  useEffect(() => {
    loadTimeSeries();
  }, []);

  const loadTimeSeries = async () => {
    setLoading(true);
    const ts = await api.getTimeSeries();
    // The API returns ISO timestamps; the chart needs short readable labels.
    setData(ts.map((point: any) => ({ ...point, timeLabel: formatSampleTime(point.measuredAt) })));
    setLoading(false);
  };

  const handleExportCsv = () => {
    if (data.length === 0) return;
    const headers = ['Timestamp', 'Voltage (V)', 'Current (A)', 'Power (W)', 'Irradiance (W/m2)', 'Cell Temp (C)', 'Efficiency (%)'];
    const rows = data.map(d => [
      d.measuredAt,
      d.voltage,
      d.current,
      d.electricalPower,
      d.irradiance,
      d.cellTemp,
      d.efficiencyPercent,
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `solarmind_telemetry_export_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-solar-navy-border/80">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            {t('analyticsTitle')}
          </h1>
          <p className="text-sm text-slate-400 mt-1 max-w-2xl">{t('analyticsSubtitle')}</p>
        </div>
        <div className="flex items-center gap-3">
          <DemoBadge type="simulated" />
          <button
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-solar-teal hover:bg-solar-teal-hover text-white text-xs font-bold shadow-glow transition-all"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{t('exportCsv')}</span>
          </button>
        </div>
      </div>

      {/* Metric Selector Tabs */}
      <div className="flex items-center gap-2">
        <button
          onClick={() => setSelectedMetric('power_irr')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            selectedMetric === 'power_irr'
              ? 'bg-solar-teal/20 text-solar-teal border border-solar-teal/40'
              : 'bg-solar-navy-card text-slate-400 border border-solar-navy-border hover:text-white'
          }`}
        >
          {t('powerVsIrradiance')}
        </button>
        <button
          onClick={() => setSelectedMetric('eff_temp')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            selectedMetric === 'eff_temp'
              ? 'bg-solar-teal/20 text-solar-teal border border-solar-teal/40'
              : 'bg-solar-navy-card text-slate-400 border border-solar-navy-border hover:text-white'
          }`}
        >
          {t('efficiencyOverTime')}
        </button>
      </div>

      {/* Main Multi-Axis Chart */}
      <div className="glass-panel rounded-2xl p-6 border border-solar-navy-border space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-bold text-white text-base">
              {selectedMetric === 'power_irr'
                ? 'Electrical Generation vs Plane-of-Array Solar Radiation'
                : 'Instantaneous Efficiency vs Estimated Cell Temperature'}
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Telemetry plotted over 24-hour diurnal cycle (5-minute interval aggregation)
            </p>
          </div>
          <button
            onClick={loadTimeSeries}
            className="p-1.5 rounded-lg bg-solar-navy-light text-slate-300 hover:text-white"
            title="Refresh series"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="h-80 w-full pt-4 relative">
          {data.length === 0 && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center text-center px-4">
              <p className="text-sm font-semibold text-white">No readings yet</p>
              <p className="text-xs text-slate-400 mt-1">
                Run an inspection or add a site, and the telemetry shows up here.
              </p>
            </div>
          )}
          <ResponsiveContainer width="100%" height="100%">
            {selectedMetric === 'power_irr' ? (
              <AreaChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorPower" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="5%" stopColor="#1AAE9F" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#1AAE9F" stopOpacity={0.0} />
                  </linearGradient>
                  <linearGradient id="colorIrr" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="5%" stopColor="#F59E0B" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#F59E0B" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="timeLabel" tick={{ fill: '#94A3B8', fontSize: 11 }} minTickGap={16} />
                <YAxis
                  yAxisId="left"
                  tick={{ fill: '#1AAE9F', fontSize: 11 }}
                  unit="W"
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  tick={{ fill: '#F59E0B', fontSize: 11 }}
                  unit="W/m²"
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#092328',
                    borderColor: '#174852',
                    borderRadius: '8px',
                    color: '#FFF',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }} />
                <Area
                  yAxisId="left"
                  type="monotone"
                  dataKey="electricalPower"
                  stroke="#1AAE9F"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#colorPower)"
                  name="Electrical Power (Watts)"
                />
                <Area
                  yAxisId="right"
                  type="monotone"
                  dataKey="irradiance"
                  stroke="#F59E0B"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#colorIrr)"
                  name="Irradiance (W/m²)"
                />
              </AreaChart>
            ) : (
              <RechartsLineChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <XAxis dataKey="timeLabel" tick={{ fill: '#94A3B8', fontSize: 11 }} minTickGap={16} />
                <YAxis
                  yAxisId="left"
                  domain={[10, 25]}
                  tick={{ fill: '#1AAE9F', fontSize: 11 }}
                  unit="%"
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  tick={{ fill: '#06B6D4', fontSize: 11 }}
                  unit="°C"
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#092328',
                    borderColor: '#174852',
                    borderRadius: '8px',
                    color: '#FFF',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }} />
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="efficiencyPercent"
                  stroke="#1AAE9F"
                  strokeWidth={2.5}
                  dot={{ r: 3 }}
                  name="Conversion Efficiency (%)"
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="cellTemp"
                  stroke="#06B6D4"
                  strokeWidth={2}
                  dot={false}
                  name="Cell Temp T_cell (°C)"
                />
              </RechartsLineChart>
            )}
          </ResponsiveContainer>
        </div>
      </div>

      {/* Important Scientific Analytics Disclaimer */}
      <div className="p-4 rounded-2xl bg-solar-navy-card border border-solar-navy-border flex items-start gap-3 text-xs">
        <Info className="w-5 h-5 text-solar-teal shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="font-bold text-white">Scientific Measurement Distinction</p>
          <p className="text-slate-400 leading-relaxed">
            Image classification alone does not directly measure energy loss in kWh. Optical defect classes indicate risk factors (e.g. dusting, bird droppings, cell cracking), but true energy output loss requires synchronized electrical voltage, current, and plane-of-array irradiance measurements.
          </p>
        </div>
      </div>
    </div>
  );
};
