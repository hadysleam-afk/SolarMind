import React from 'react';
import { Link } from 'react-router-dom';
import {
  Sun,
  Camera,
  Cpu,
  Calculator,
  ShieldAlert,
  ArrowRight,
  CheckCircle2,
  Activity,
  Layers,
  Sparkles,
  ExternalLink,
  Zap,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { DemoBadge } from '../components/common/DemoBadge';

export const LandingPage: React.FC = () => {
  const { t, locale, isRtl } = useLanguage();

  const taxonomy = [
    { title: 'Clean', desc: 'Nominal surface without obstruction', color: 'from-emerald-500/20 to-teal-500/10' },
    { title: 'Bird-Drop', desc: 'Localized organic soiling & hot-spot risk', color: 'from-amber-500/20 to-orange-500/10' },
    { title: 'Dusty', desc: 'Particulate soiling causing optical attenuation', color: 'from-yellow-600/20 to-amber-500/10' },
    { title: 'Snow-Covered', desc: 'Cryogenic blockage reducing power to near zero', color: 'from-cyan-500/20 to-blue-500/10' },
    { title: 'Electrical-Damage', desc: 'Visible surface damage: burn marks, discolouration or cracked glass', color: 'from-rose-500/20 to-red-600/10' },
    { title: 'Physical-Damage', desc: 'Mechanical microcracks and cell fractures', color: 'from-purple-500/20 to-pink-500/10' },
  ];

  return (
    <div className="space-y-20 py-4">
      {/* Hero Section */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-b from-solar-navy-card/90 via-solar-navy/60 to-solar-navy-deep p-8 sm:p-12 border border-solar-navy-border shadow-glow">
        <div className="absolute top-0 right-0 -mt-10 -mr-10 w-96 h-96 bg-solar-teal/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-0 -mb-10 -ml-10 w-80 h-80 bg-solar-amber/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 max-w-3xl space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-solar-teal/10 border border-solar-teal/30 text-solar-teal text-xs font-semibold">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Interdisciplinary AI & Photovoltaic Physics Platform</span>
          </div>

          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-white leading-tight">
            Next-Generation <span className="text-gradient">Solar Asset</span> Analytics & Physics
          </h1>

          <p className="text-base sm:text-lg text-slate-300 leading-relaxed max-w-2xl">
            SolarMind AI combines deep residual computer vision with first-principles photovoltaic physics.
            Inspect module surface defects, quantify conversion efficiencies, and estimate temperature deratings with full scientific transparency.
          </p>

          <div className="flex flex-wrap items-center gap-4 pt-2">
            <Link
              to="/studio"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-solar-teal hover:bg-solar-teal-hover text-white font-bold text-sm shadow-glow transition-all transform hover:-translate-y-0.5"
            >
              <Camera className="w-4 h-4" />
              <span>Launch AI Inspection Studio</span>
              <ArrowRight className={`w-4 h-4 ${isRtl ? 'rotate-180' : ''}`} />
            </Link>

            <Link
              to="/physics"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-solar-navy-light hover:bg-solar-navy-border text-white font-semibold text-sm border border-solar-navy-border transition-all"
            >
              <Calculator className="w-4 h-4 text-solar-teal" />
              <span>Explore Physics Lab</span>
            </Link>

            <Link
              to="/dashboard"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl text-slate-300 hover:text-white text-sm font-medium transition-colors"
            >
              <span>View Dashboard</span>
            </Link>
          </div>

          <p className="text-[11px] text-slate-400 leading-relaxed max-w-xl">{t('landingDemoNote')}</p>

          {/* Quick Metrics Strip */}
          <div className="pt-8 border-t border-solar-navy-border/60 grid grid-cols-2 sm:grid-cols-4 gap-4 text-start">
            <div>
              <p className="text-xs text-slate-400 font-medium">Deployed Classifier</p>
              <p className="text-xl font-bold text-solar-teal">94.1%</p>
              <p className="text-[10px] text-slate-400">Held-out test (409 images)</p>
            </div>
            <div>
              <p className="text-xs text-slate-400 font-medium">On a New Source</p>
              <p className="text-xl font-bold text-white">75.7%</p>
              <p className="text-[10px] text-slate-400">Cross-dataset (1,015 images)</p>
            </div>
            <div>
              <p className="text-xs text-slate-400 font-medium">Defect Taxonomy</p>
              <p className="text-xl font-bold text-solar-amber">6 Classes</p>
              <p className="text-[10px] text-slate-400">Clean, Soiling, Cracks</p>
            </div>
            <div>
              <p className="text-xs text-slate-400 font-medium">Physics Modeling</p>
              <p className="text-xl font-bold text-cyan-400">P = V × I</p>
              <p className="text-[10px] text-slate-400">NOCT Thermal Derating</p>
            </div>
          </div>
        </div>
      </section>

      {/* 6-Class Taxonomy Visual Cards */}
      <section className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-white tracking-tight">
              Standard Photovoltaic Surface Taxonomy
            </h2>
            <p className="text-sm text-slate-400 mt-1">
              Classifying modules across 6 critical operational states evaluated in research benchmarks.
            </p>
          </div>
          <Link
            to="/models"
            className="text-xs font-semibold text-solar-teal hover:underline inline-flex items-center gap-1"
          >
            <span>View All Evaluated Models & Metrics</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {taxonomy.map((item, idx) => (
            <div
              key={item.title}
              className="glass-panel rounded-2xl p-5 border border-solar-navy-border/80 hover:border-solar-teal/40 transition-all group"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono text-solar-teal">0{idx + 1}</span>
                <span className="w-2 h-2 rounded-full bg-solar-teal/60 group-hover:bg-solar-teal transition-colors" />
              </div>
              <h3 className="text-lg font-bold text-white mt-3 group-hover:text-solar-teal transition-colors">
                {item.title}
              </h3>
              <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Workflow & Tri-Tier Architecture */}
      <section className="glass-panel rounded-3xl p-8 sm:p-10 border border-solar-navy-border">
        <div className="max-w-2xl mb-8">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-solar-teal/10 text-solar-teal text-xs font-semibold mb-3">
            <Zap className="w-3.5 h-3.5" />
            <span>Architecture & Orchestration</span>
          </div>
          <h2 className="text-2xl font-bold text-white">Full-Stack Interdisciplinary Workflow</h2>
          <p className="text-sm text-slate-400 mt-2">
            Built as a robust multi-service monorepo isolating compute-heavy AI/physics inference from API persistence and responsive frontend interaction.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="p-5 rounded-2xl bg-solar-navy-deep border border-solar-navy-border space-y-3">
            <div className="w-9 h-9 rounded-xl bg-solar-teal/20 text-solar-teal flex items-center justify-center font-bold text-sm">
              1
            </div>
            <h3 className="font-bold text-white text-base">Web Client (React & Vite)</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Provides bilingual responsive interface (Arabic & English), Recharts analytics, physics simulations, and inspection uploads.
            </p>
            <div className="pt-2 text-[11px] text-solar-teal font-mono">apps/web (Port 5173)</div>
          </div>

          <div className="p-5 rounded-2xl bg-solar-navy-deep border border-solar-navy-border space-y-3">
            <div className="w-9 h-9 rounded-xl bg-solar-amber/20 text-solar-amber flex items-center justify-center font-bold text-sm">
              2
            </div>
            <h3 className="font-bold text-white text-base">Node.js API (Express & Prisma)</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Orchestrates JWT authentication, asset CRUD for sites and panels, inspection persistence, and proxies AI requests.
            </p>
            <div className="pt-2 text-[11px] text-solar-amber font-mono">apps/api (Port 4000)</div>
          </div>

          <div className="p-5 rounded-2xl bg-solar-navy-deep border border-solar-navy-border space-y-3">
            <div className="w-9 h-9 rounded-xl bg-cyan-500/20 text-cyan-400 flex items-center justify-center font-bold text-sm">
              3
            </div>
            <h3 className="font-bold text-white text-base">Python Service (FastAPI & Torch)</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Executes MobileNetV3-Small (ONNX) inference or a transparent mock demo, first-principles PV equations, and NOCT thermal calculations.
            </p>
            <div className="pt-2 text-[11px] text-cyan-400 font-mono">services/ai-physics (Port 8000)</div>
          </div>
        </div>
      </section>

      {/* Physics Spotlight */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-center">
        <div className="space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/10 text-cyan-400 text-xs font-semibold">
            <Calculator className="w-3.5 h-3.5" />
            <span>First-Principles Photovoltaics</span>
          </div>
          <h2 className="text-3xl font-bold text-white tracking-tight">
            Physics-Informed Modeling, Not Just Pixel Predictions
          </h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            Image classification detects surface defects, but physical sensors dictate actual electrical output.
            SolarMind AI couples visual classification with rigorous PV energy balances and thermal losses.
          </p>
          <ul className="space-y-2 text-xs text-slate-400">
            <li className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-solar-teal" />
              <span>Electrical output calculated directly from operating voltage and current (P = V × I).</span>
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-solar-teal" />
              <span>Solar radiant power quantified via plane-of-array irradiance and aperture area (P_in = G × A).</span>
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-solar-teal" />
              <span>Cell thermal derating via Nominal Operating Cell Temperature (NOCT) model.</span>
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-solar-teal" />
              <span>Shockley-Queisser physical sanity validation flags uncalibrated or impossible sensors.</span>
            </li>
          </ul>
          <div className="pt-2">
            <Link
              to="/physics"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-solar-teal text-white text-xs font-bold shadow-glow"
            >
              <span>Open Interactive PV Calculator</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        {/* Visual Formula Card */}
        <div className="glass-panel rounded-2xl p-6 border border-solar-navy-border space-y-4 font-mono text-xs">
          <div className="flex items-center justify-between pb-3 border-b border-solar-navy-border">
            <span className="text-solar-teal font-bold"># Photovoltaic Formulation Matrix</span>
            <span className="text-slate-400 text-[10px]">SI Units Standard</span>
          </div>
          <div className="p-3 rounded-lg bg-solar-navy-deep border border-solar-navy-border/60">
            <p className="text-slate-400 text-[11px]">// 1. Electrical Power Generation</p>
            <p className="text-white text-sm font-semibold mt-1">P_out = V [Volts] × I [Amperes]</p>
          </div>
          <div className="p-3 rounded-lg bg-solar-navy-deep border border-solar-navy-border/60">
            <p className="text-slate-400 text-[11px]">// 2. Incident Solar Radiant Power</p>
            <p className="text-white text-sm font-semibold mt-1">P_in = G [W/m²] × A [m²]</p>
          </div>
          <div className="p-3 rounded-lg bg-solar-navy-deep border border-solar-navy-border/60">
            <p className="text-slate-400 text-[11px]">// 3. Optical-to-Electrical Conversion Efficiency</p>
            <p className="text-solar-teal text-sm font-semibold mt-1">η = (P_out / P_in) × 100%</p>
          </div>
          <div className="p-3 rounded-lg bg-solar-navy-deep border border-solar-navy-border/60">
            <p className="text-slate-400 text-[11px]">// 4. Cell Temperature Estimation (NOCT)</p>
            <p className="text-amber-400 text-sm font-semibold mt-1">T_cell = T_amb + ((NOCT - 20) / 800) × G</p>
          </div>
        </div>
      </section>
    </div>
  );
};
