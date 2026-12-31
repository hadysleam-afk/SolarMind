import React from 'react';
import { Link } from 'react-router-dom';
import {
  Camera,
  Calculator,
  ArrowRight,
  CheckCircle2,
  Sparkles,
  Zap,
  Wallet,
  Wrench,
  Users,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

export const LandingPage: React.FC = () => {
  const { t, isRtl } = useLanguage();

  const taxonomy = [
    { title: 'Clean', desc: 'Nominal surface without obstruction', color: 'from-emerald-500/20 to-teal-500/10' },
    { title: 'Bird-Drop', desc: 'Localized organic soiling & hot-spot risk', color: 'from-amber-500/20 to-orange-500/10' },
    { title: 'Dusty', desc: 'Particulate soiling causing optical attenuation', color: 'from-yellow-600/20 to-amber-500/10' },
    { title: 'Snow-Covered', desc: 'Cryogenic blockage reducing power to near zero', color: 'from-cyan-500/20 to-blue-500/10' },
    { title: 'Electrical-Damage', desc: 'Visible surface damage: burn marks, discolouration or cracked glass', color: 'from-rose-500/20 to-red-600/10' },
    { title: 'Physical-Damage', desc: 'Mechanical microcracks and cell fractures', color: 'from-purple-500/20 to-pink-500/10' },
  ];

  const steps = [
    {
      title: 'Photograph the module',
      body: 'A phone or drone photo is enough. Six surface states come back: clean, dusty, bird droppings, snow, electrical damage, physical damage.',
      tag: 'AI Inspection Studio',
      tone: 'teal',
    },
    {
      title: 'Turn the label into money',
      body: 'Your kWh price, your site\u2019s own yield, the module\u2019s rated power and the days the fault has been open produce one figure you can take to a manager.',
      tag: 'Cleaning decision · Fault priorities',
      tone: 'amber',
    },
    {
      title: 'Send someone',
      body: 'The fault becomes a work order with an owner and a date. When it is verified, it leaves the list and stops counting as a loss.',
      tag: 'Work orders · PDF report',
      tone: 'cyan',
    },
  ];

  const audience = [
    {
      title: 'O&M contractors',
      body: 'Protect the availability or performance-ratio number you signed for, and hand the owner evidence when output drops.',
    },
    {
      title: 'Asset owners',
      body: 'Check the contractor you pay, in money rather than in monthly reports: is the cleaning interval right, is the fault being fixed.',
    },
    {
      title: 'EPC and installers',
      body: 'A per-array condition record at handover, which shortens the arguments during the defect-liability period.',
    },
    {
      title: 'Single-site operators',
      body: 'What to fix first, without a SCADA analyst and without a monitoring contract.',
    },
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
            <span>Inspection and cleaning decisions for solar O&amp;M</span>
          </div>

          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-white leading-tight">
            Know what each panel is <span className="text-gradient">losing</span>, and what it costs, before the output curve shows it.
          </h1>

          <p className="text-base sm:text-lg text-slate-300 leading-relaxed max-w-2xl">
            SolarMind reads a photo of a module, names the condition, and turns it into money: what the loss
            costs per day, whether cleaning now pays for itself, and which fault to fix first. Arabic and
            English, built for solar O&amp;M teams.
          </p>

          <div className="flex flex-wrap items-center gap-4 pt-2">
            <Link
              to="/studio"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-solar-teal hover:bg-solar-teal-hover text-white font-bold text-sm shadow-glow transition-all transform hover:-translate-y-0.5"
            >
              <Camera className="w-4 h-4" />
              <span>Open the demo</span>
              <ArrowRight className={`w-4 h-4 ${isRtl ? 'rotate-180' : ''}`} />
            </Link>

            <a
              href="mailto:hadysleam@gmail.com?subject=SolarMind%20pilot%20-%2015%20minutes"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-solar-navy-light hover:bg-solar-navy-border text-white font-semibold text-sm border border-solar-navy-border transition-all"
            >
              <Wallet className="w-4 h-4 text-solar-teal" />
              <span>Book 15 minutes about your site</span>
            </a>

            <Link
              to="/priorities"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl text-slate-300 hover:text-white text-sm font-medium transition-colors"
            >
              <span>See fault priorities</span>
            </Link>
          </div>

          <p className="text-[11px] text-slate-400 leading-relaxed max-w-xl">{t('landingDemoNote')}</p>

          {/* What the screens answer */}
          <div className="pt-8 border-t border-solar-navy-border/60 grid grid-cols-1 sm:grid-cols-3 gap-4 text-start">
            <div>
              <p className="text-xs text-slate-400 font-medium">Per day</p>
              <p className="text-xl font-bold text-solar-teal">Your currency</p>
              <p className="text-[10px] text-slate-400">Every open fault priced from the day it was found.</p>
            </div>
            <div>
              <p className="text-xs text-slate-400 font-medium">Per visit</p>
              <p className="text-xl font-bold text-white">Payback</p>
              <p className="text-[10px] text-slate-400">Whether cleaning this week pays for itself.</p>
            </div>
            <div>
              <p className="text-xs text-slate-400 font-medium">Per module</p>
              <p className="text-xl font-bold text-solar-amber">One cause</p>
              <p className="text-[10px] text-slate-400">The condition behind a drop the portal cannot explain.</p>
            </div>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="glass-panel rounded-3xl p-8 sm:p-10 border border-solar-navy-border">
        <div className="max-w-2xl mb-8">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-solar-teal/10 text-solar-teal text-xs font-semibold mb-3">
            <Zap className="w-3.5 h-3.5" />
            <span>How it works</span>
          </div>
          <h2 className="text-2xl font-bold text-white">One photo in, a priced decision out</h2>
          <p className="text-sm text-slate-400 mt-2">
            The inspection, the money and the work order are the same record, so the next person does not
            have to reconstruct why a module was flagged.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {steps.map((step, idx) => (
            <div key={step.title} className="p-5 rounded-2xl bg-solar-navy-deep border border-solar-navy-border space-y-3">
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-sm ${
                  step.tone === 'teal'
                    ? 'bg-solar-teal/20 text-solar-teal'
                    : step.tone === 'amber'
                      ? 'bg-solar-amber/20 text-solar-amber'
                      : 'bg-cyan-500/20 text-cyan-400'
                }`}
              >
                {idx + 1}
              </div>
              <h3 className="font-bold text-white text-base">{step.title}</h3>
              <p className="text-xs text-slate-400 leading-relaxed">{step.body}</p>
              <div className="pt-2 text-[11px] text-solar-teal font-mono">{step.tag}</div>
            </div>
          ))}
        </div>
      </section>

      {/* 6-Class Taxonomy Visual Cards */}
      <section className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-white tracking-tight">
              What the model looks at
            </h2>
            <p className="text-sm text-slate-400 mt-1 max-w-2xl">
              Six conditions, one photo each. Strongest on clean, dusty and snow; weakest on bird droppings
              and on electrical and physical damage, where training photos are few.
            </p>
          </div>
          <Link
            to="/models"
            className="text-xs font-semibold text-solar-teal hover:underline inline-flex items-center gap-1"
          >
            <span>Model evaluation</span>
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

      {/* Physics Spotlight */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-center">
        <div className="space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/10 text-cyan-400 text-xs font-semibold">
            <Calculator className="w-3.5 h-3.5" />
            <span>Physics, applied to a bill</span>
          </div>
          <h2 className="text-3xl font-bold text-white tracking-tight">
            Why a photo alone isn&apos;t enough
          </h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            A label is not a decision. SolarMind puts the label next to the electrical reality: what the module
            should produce at the irradiance and temperature it is actually running at, what it produced, and
            what the gap is worth. The physics is the same NOCT model your engineers already use; what is new
            is that it ends in a currency, not a percentage.
          </p>
          <ul className="space-y-2 text-xs text-slate-400">
            <li className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-solar-teal" />
              <span>Output from the readings that were actually submitted (P = V × I).</span>
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-solar-teal" />
              <span>Incident power from plane-of-array irradiance and aperture area (P_in = G × A).</span>
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-solar-teal" />
              <span>Cell temperature and thermal derating from the NOCT model.</span>
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-solar-teal" />
              <span>Sanity checks that flag uncalibrated or impossible sensor values instead of reporting them.</span>
            </li>
          </ul>
          <div className="pt-2">
            <Link
              to="/cleaning"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-solar-teal text-white text-xs font-bold shadow-glow"
            >
              <span>Open the cleaning decision</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        {/* Visual Formula Card */}
        <div className="glass-panel rounded-2xl p-6 border border-solar-navy-border space-y-4 font-mono text-xs">
          <div className="flex items-center justify-between pb-3 border-b border-solar-navy-border">
            <span className="text-solar-teal font-bold"># Photovoltaic formulation</span>
            <span className="text-slate-400 text-[10px]">SI units</span>
          </div>
          <div className="p-3 rounded-lg bg-solar-navy-deep border border-solar-navy-border/60">
            <p className="text-slate-400 text-[11px]">// 1. Electrical power</p>
            <p className="text-white text-sm font-semibold mt-1">P_out = V [Volts] × I [Amperes]</p>
          </div>
          <div className="p-3 rounded-lg bg-solar-navy-deep border border-solar-navy-border/60">
            <p className="text-slate-400 text-[11px]">// 2. Incident solar power</p>
            <p className="text-white text-sm font-semibold mt-1">P_in = G [W/m²] × A [m²]</p>
          </div>
          <div className="p-3 rounded-lg bg-solar-navy-deep border border-solar-navy-border/60">
            <p className="text-slate-400 text-[11px]">// 3. Conversion efficiency</p>
            <p className="text-solar-teal text-sm font-semibold mt-1">η = (P_out / P_in) × 100%</p>
          </div>
          <div className="p-3 rounded-lg bg-solar-navy-deep border border-solar-navy-border/60">
            <p className="text-slate-400 text-[11px]">// 4. Cell temperature (NOCT)</p>
            <p className="text-amber-400 text-sm font-semibold mt-1">T_cell = T_amb + ((NOCT - 20) / 800) × G</p>
          </div>
        </div>
      </section>

      {/* Where this stands */}
      <section className="glass-panel rounded-3xl p-8 sm:p-10 border border-solar-navy-border space-y-6">
        <div className="max-w-3xl space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-solar-amber/10 text-solar-amber text-xs font-semibold">
            <Wrench className="w-3.5 h-3.5" />
            <span>Where this stands</span>
          </div>
          <h2 className="text-2xl font-bold text-white">A working product, before its first customer site</h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            Live demo, a real classifier, a real database, work orders and PDF reports. It has not yet run on a
            customer&apos;s site: every published number comes from public photographs of panels. One month on
            one site is the next step, and the first pilot&apos;s numbers get published, good or bad.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
          <div className="p-4 rounded-2xl bg-solar-navy-deep border border-solar-navy-border">
            <p className="text-xl font-bold text-solar-teal">80.8%</p>
            <p className="text-[11px] text-slate-400 mt-1">99 held-out images, same data family</p>
          </div>
          <div className="p-4 rounded-2xl bg-solar-navy-deep border border-solar-navy-border">
            <p className="text-xl font-bold text-white">74.4%</p>
            <p className="text-[11px] text-slate-400 mt-1">117 images from a source never seen in training</p>
          </div>
          <div className="p-4 rounded-2xl bg-solar-navy-deep border border-solar-navy-border">
            <p className="text-xl font-bold text-solar-amber">91.1%</p>
            <p className="text-[11px] text-slate-400 mt-1">45 real photos of clean installations, read clean</p>
          </div>
        </div>

        <p className="text-[11px] text-slate-400 leading-relaxed">
          Decision support, not an electrical diagnostic and not a certification. Per-class results and the
          method are on the{' '}
          <Link to="/models" className="text-solar-teal hover:underline">
            model evaluation
          </Link>{' '}
          page.
        </p>
      </section>

      {/* Who it is for */}
      <section className="space-y-6">
        <div className="flex items-center gap-2">
          <Users className="w-5 h-5 text-solar-teal" />
          <h2 className="text-2xl font-bold text-white tracking-tight">Who it is for</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {audience.map(item => (
            <div key={item.title} className="glass-panel rounded-2xl p-5 border border-solar-navy-border/80">
              <h3 className="text-sm font-bold text-white">{item.title}</h3>
              <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">{item.body}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
