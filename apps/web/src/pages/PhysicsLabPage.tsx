import React, { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Calculator,
  Zap,
  Sun,
  Thermometer,
  ShieldAlert,
  ArrowRight,
  TrendingDown,
  Info,
  CheckCircle2,
  RefreshCw,
  Camera,
} from 'lucide-react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import { useLanguage } from '../context/LanguageContext';
import { api, PhysicsParams, PhysicsResult } from '../api/client';
import { MetricCard } from '../components/common/MetricCard';
import { DemoBadge } from '../components/common/DemoBadge';

export const PhysicsLabPage: React.FC = () => {
  const { t, isRtl } = useLanguage();
  const [searchParams] = useSearchParams();

  // Inputs
  const [voltage, setVoltage] = useState<number>(41.2);
  const [current, setCurrent] = useState<number>(12.8);
  const [irradiance, setIrradiance] = useState<number>(1000.0);
  const [panelArea, setPanelArea] = useState<number>(2.58);
  const [ambientTemp, setAmbientTemp] = useState<number>(30.0);
  const [noct, setNoct] = useState<number>(45.0);
  const [tempCoeff, setTempCoeff] = useState<number>(-0.38);

  // Results & Curves
  const [result, setResult] = useState<PhysicsResult | null>(null);
  const [curveData, setCurveData] = useState<any | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const calculatePhysics = async () => {
    setErrorMsg(null);
    if (voltage < 0 || current < 0) {
      setErrorMsg('Voltage and Current cannot be negative for photovoltaic generation.');
      return;
    }
    if (irradiance <= 0 || panelArea <= 0) {
      setErrorMsg('Irradiance and Panel Area must be strictly positive (greater than 0).');
      return;
    }

    try {
      const res = await api.calculatePhysics({
        voltage,
        current,
        irradiance,
        panel_area: panelArea,
        ambient_temp: ambientTemp,
        noct,
        temp_coefficient: tempCoeff,
      });
      setResult(res);

      // Also simulate parametric I-V / P-V curve for this irradiance
      const curves = await api.simulateCurves({
        v_oc: 49.5,
        i_sc: 13.8,
        v_mp: voltage || 41.2,
        i_mp: current || 12.8,
        irradiance,
      });
      setCurveData(curves);
    } catch (err: any) {
      setErrorMsg(err.message || 'Physics computation failed');
    }
  };

  useEffect(() => {
    calculatePhysics();
  }, [voltage, current, irradiance, panelArea, ambientTemp, noct, tempCoeff]);

  // Accept readings handed over from the inspection studio or a stored report.
  useEffect(() => {
    const v = parseFloat(searchParams.get('voltage') || '');
    const i = parseFloat(searchParams.get('current') || '');
    const g = parseFloat(searchParams.get('irradiance') || '');
    const amb = parseFloat(searchParams.get('ambient') || '');
    const area = parseFloat(searchParams.get('area') || '');
    if (!Number.isNaN(v)) setVoltage(v);
    if (!Number.isNaN(i)) setCurrent(i);
    if (!Number.isNaN(g)) setIrradiance(g);
    if (!Number.isNaN(amb)) setAmbientTemp(amb);
    if (!Number.isNaN(area)) setPanelArea(area);
  }, [searchParams]);

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-solar-navy-border/80">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            {t('physicsTitle')}
          </h1>
          <p className="text-sm text-slate-400 mt-1 max-w-3xl">{t('physicsSubtitle')}</p>
        </div>
        <Link
          to={`/studio?voltage=${voltage}&current=${current}&irradiance=${irradiance}&ambient=${ambientTemp}`}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-solar-teal hover:bg-solar-teal-hover text-white text-xs font-bold shadow-glow transition-all shrink-0"
        >
          <Camera className="w-3.5 h-3.5" />
          <span>{t('useInStudio')}</span>
          <ArrowRight className={`w-3.5 h-3.5 ${isRtl ? 'rotate-180' : ''}`} />
        </Link>
      </div>

      {/* Governing Equations Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="glass-panel rounded-2xl p-4 border border-solar-navy-border space-y-1.5 font-mono text-xs">
          <span className="text-[10px] text-solar-teal uppercase tracking-wider font-bold">Equation 01</span>
          <p className="text-white font-bold text-sm">P = V × I</p>
          <p className="text-slate-400 text-[11px]">Instantaneous electrical power output in Watts.</p>
        </div>
        <div className="glass-panel rounded-2xl p-4 border border-solar-navy-border space-y-1.5 font-mono text-xs">
          <span className="text-[10px] text-solar-amber uppercase tracking-wider font-bold">Equation 02</span>
          <p className="text-white font-bold text-sm">P_in = G × A</p>
          <p className="text-slate-400 text-[11px]">Solar radiant incident energy over surface area.</p>
        </div>
        <div className="glass-panel rounded-2xl p-4 border border-solar-navy-border space-y-1.5 font-mono text-xs">
          <span className="text-[10px] text-cyan-400 uppercase tracking-wider font-bold">Equation 03</span>
          <p className="text-white font-bold text-sm">η = (P / P_in) × 100%</p>
          <p className="text-slate-400 text-[11px]">Optical photon-to-electron conversion efficiency.</p>
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2 font-medium">
          <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Main Interactive Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Inputs (5 cols) */}
        <div className="lg:col-span-5 glass-panel rounded-2xl p-6 border border-solar-navy-border space-y-5">
          <div className="flex items-center justify-between pb-3 border-b border-solar-navy-border">
            <h3 className="font-bold text-white text-base flex items-center gap-2">
              <Calculator className="w-4 h-4 text-solar-teal" />
              <span>{t('calcInputs')}</span>
            </h3>
            <span className="text-[10px] text-solar-teal font-mono">Live Recalculation</span>
          </div>

          <div className="space-y-4 text-xs">
            <div>
              <div className="flex justify-between text-slate-300 mb-1">
                <span>Operating Voltage (V)</span>
                <span className="font-mono text-solar-teal font-bold">{voltage} V</span>
              </div>
              <input
                type="range"
                min="0"
                max="80"
                step="0.5"
                value={voltage}
                onChange={e => setVoltage(parseFloat(e.target.value))}
                className="w-full accent-solar-teal"
              />
            </div>

            <div>
              <div className="flex justify-between text-slate-300 mb-1">
                <span>Operating Current (I)</span>
                <span className="font-mono text-solar-teal font-bold">{current} A</span>
              </div>
              <input
                type="range"
                min="0"
                max="25"
                step="0.1"
                value={current}
                onChange={e => setCurrent(parseFloat(e.target.value))}
                className="w-full accent-solar-teal"
              />
            </div>

            <div>
              <div className="flex justify-between text-slate-300 mb-1">
                <span>Plane-of-Array Irradiance (G)</span>
                <span className="font-mono text-solar-amber font-bold">{irradiance} W/m²</span>
              </div>
              <input
                type="range"
                min="100"
                max="1350"
                step="25"
                value={irradiance}
                onChange={e => setIrradiance(parseFloat(e.target.value))}
                className="w-full accent-solar-amber"
              />
            </div>

            <div>
              <div className="flex justify-between text-slate-300 mb-1">
                <span>Panel Aperture Area (A)</span>
                <span className="font-mono text-white font-bold">{panelArea} m²</span>
              </div>
              <input
                type="range"
                min="0.5"
                max="5.0"
                step="0.05"
                value={panelArea}
                onChange={e => setPanelArea(parseFloat(e.target.value))}
                className="w-full accent-solar-teal"
              />
            </div>

            <div className="pt-2 border-t border-solar-navy-border/60">
              <span className="text-[11px] font-semibold text-slate-400 block mb-3">
                Thermal Derating Model (NOCT Method)
              </span>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-[10px] text-slate-400">T_amb (°C)</label>
                  <input
                    type="number"
                    value={ambientTemp}
                    onChange={e => setAmbientTemp(parseFloat(e.target.value))}
                    dir="ltr"
                    className="w-full mt-1 bg-solar-navy-deep border border-solar-navy-border rounded-lg px-2 py-1 text-white text-xs font-mono text-left"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-slate-400">NOCT (°C)</label>
                  <input
                    type="number"
                    value={noct}
                    onChange={e => setNoct(parseFloat(e.target.value))}
                    dir="ltr"
                    className="w-full mt-1 bg-solar-navy-deep border border-solar-navy-border rounded-lg px-2 py-1 text-white text-xs font-mono text-left"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-slate-400">γ (%/°C)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={tempCoeff}
                    onChange={e => setTempCoeff(parseFloat(e.target.value))}
                    dir="ltr"
                    className="w-full mt-1 bg-solar-navy-deep border border-solar-navy-border rounded-lg px-2 py-1 text-white text-xs font-mono text-left"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Output & Curves (7 cols) */}
        <div className="lg:col-span-7 space-y-6">
          {result && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="glass-panel rounded-xl p-4 border border-solar-navy-border space-y-1">
                <span className="text-[10px] uppercase font-bold text-slate-400">Electrical Power</span>
                <p className="text-xl font-extrabold text-white font-mono">
                  <span dir="ltr" className="inline-block">
                    {result.electrical_power_watts} W
                  </span>
                </p>
                <p className="text-[10px] text-solar-teal font-mono">{result.electrical_power_kw} kW</p>
              </div>

              <div className="glass-panel rounded-xl p-4 border border-solar-navy-border space-y-1">
                <span className="text-[10px] uppercase font-bold text-slate-400">Solar Input Power</span>
                <p className="text-xl font-extrabold text-white font-mono">
                  <span dir="ltr" className="inline-block">
                    {result.solar_input_power_watts} W
                  </span>
                </p>
                <p className="text-[10px] text-solar-amber font-mono">{result.solar_input_power_kw} kW</p>
              </div>

              <div className="glass-panel rounded-xl p-4 border border-solar-navy-border space-y-1">
                <span className="text-[10px] uppercase font-bold text-slate-400">Efficiency (η)</span>
                <p
                  className={`text-xl font-extrabold font-mono ${
                    result.exceeds_shockley_queisser ? 'text-rose-400' : 'text-solar-teal'
                  }`}
                >
                  <span dir="ltr" className="inline-block">
                    {result.instantaneous_efficiency_percent}%
                  </span>
                </p>
                <p className="text-[10px] text-slate-400">P_out / P_in</p>
              </div>

              <div className="glass-panel rounded-xl p-4 border border-solar-navy-border space-y-1">
                <span className="text-[10px] uppercase font-bold text-slate-400">Cell Temp (NOCT)</span>
                <p className="text-xl font-extrabold text-cyan-400 font-mono">
                  <span dir="ltr" className="inline-block">
                    {result.cell_temperature_celsius}°C
                  </span>
                </p>
                <p className="text-[10px] text-slate-400">STC: 25.0°C</p>
              </div>
            </div>
          )}

          {/* Shockley-Queisser Limit Warning if triggered */}
          {result?.exceeds_shockley_queisser && (
            <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs space-y-1">
              <p className="font-bold flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-rose-400" />
                <span>Shockley-Queisser Limit Warning</span>
              </p>
              <p className="text-[11px] leading-relaxed text-slate-300">
                Calculated conversion efficiency ({result.instantaneous_efficiency_percent}%) exceeds the fundamental thermodynamic Shockley-Queisser limit (~33.7%) for single-junction silicon solar cells under non-concentrated terrestrial sunlight. Please check voltage and irradiance calibration.
              </p>
            </div>
          )}

          {/* Parametric I-V and P-V Curve Chart */}
          <div className="glass-panel rounded-2xl p-5 border border-solar-navy-border space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="font-bold text-white text-sm">
                  Simulated I-V and P-V Characteristic Curves
                </h4>
                <p className="text-[11px] text-slate-400">
                  Current (A) and Power (W) as a function of terminal Voltage (V) at {irradiance} W/m²
                </p>
              </div>
              <DemoBadge type="simulated" />
            </div>

            <div className="h-64 w-full pt-2">
              {curveData && (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={curveData.points} margin={{ top: 10, right: 10, left: -20, bottom: 5 }}>
                    <XAxis
                      dataKey="voltage"
                      tick={{ fill: '#94A3B8', fontSize: 10 }}
                      unit="V"
                    />
                    <YAxis
                      yAxisId="left"
                      tick={{ fill: '#1AAE9F', fontSize: 10 }}
                      unit="A"
                    />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      tick={{ fill: '#F59E0B', fontSize: 10 }}
                      unit="W"
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#092328',
                        borderColor: '#174852',
                        borderRadius: '8px',
                        color: '#FFF',
                        fontSize: '11px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} />
                    <Line
                      yAxisId="left"
                      type="monotone"
                      dataKey="current"
                      stroke="#1AAE9F"
                      strokeWidth={2}
                      dot={false}
                      name="Current I (A)"
                    />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="power"
                      stroke="#F59E0B"
                      strokeWidth={2}
                      dot={false}
                      name="Power P (W)"
                    />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          {/* Scientific Commentary Notes */}
          {result?.notes && result.notes.length > 0 && (
            <div className="p-4 rounded-xl bg-solar-navy-card border border-solar-navy-border space-y-1.5 text-xs">
              <span className="font-bold text-white flex items-center gap-1.5 text-[11px]">
                <Info className="w-3.5 h-3.5 text-solar-teal" />
                <span>Thermodynamic Observations</span>
              </span>
              <ul className="space-y-1 text-slate-300 text-[11px]">
                {result.notes.map((note, idx) => (
                  <li key={idx} className="flex items-start gap-1.5" dir="ltr">
                    <span className="text-solar-teal">•</span>
                    <span className="text-start">{note}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
