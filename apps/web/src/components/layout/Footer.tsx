import React from 'react';
import { Sun, ExternalLink, ShieldCheck, FileCode, BookOpen } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

export const Footer: React.FC = () => {
  const { t, locale } = useLanguage();

  return (
    <footer className="bg-solar-navy border-t border-solar-navy-border mt-16 text-slate-400 text-xs">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          {/* Col 1: Identity */}
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Sun className="w-5 h-5 text-solar-teal" />
              <span className="font-extrabold text-base text-white">SolarMind AI</span>
            </div>
            <p className="text-slate-400 leading-relaxed">
              Interdisciplinary engineering platform uniting Computer Vision, Photovoltaic Physics, and Full-Stack Systems.
            </p>
            <div className="flex items-center gap-2 text-[11px] text-solar-teal">
              <ShieldCheck className="w-4 h-4" />
              <span>Standard 6-Class PV Defect Taxonomy</span>
            </div>
          </div>

          {/* Col 2: Scientific Foundations */}
          <div className="space-y-2">
            <h4 className="font-semibold text-white uppercase tracking-wider text-[11px]">
              Scientific Foundation
            </h4>
            <ul className="space-y-1.5 text-slate-400">
              <li>P = V × I (Electrical Power)</li>
              <li>P_in = G × A (Solar Radiant Power)</li>
              <li>η = (P / P_in) × 100% (Efficiency)</li>
              <li>NOCT Thermal Derating Model</li>
              <li>Shockley-Queisser Boundary Limits</li>
            </ul>
          </div>

          {/* Col 3: Research & External Context */}
          <div className="space-y-2">
            <h4 className="font-semibold text-white uppercase tracking-wider text-[11px]">
              Research & Benchmarks
            </h4>
            <ul className="space-y-1.5">
              <li>
                <a
                  href="https://www.kaggle.com/code/alasaar/notebook6e9dbe5991"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-solar-teal hover:underline"
                >
                  <FileCode className="w-3.5 h-3.5" />
                  <span>Kaggle Notebook (alasaar)</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </li>
              <li>
                <a
                  href="https://solar-panels.streamlit.app/"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-slate-300 hover:text-white hover:underline"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Streamlit Interactive App</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </li>
              {/* Published in the notebook above, not measured on this deployment (model_card.json: external_benchmarks). */}
              <li className="text-slate-500">Third-party benchmarks from that notebook, not our deployed model:</li>
              <li>Fine-Tuned ResNet-50: 91.38% Val Acc</li>
              <li>Soft Voting Ensemble: 90.23% Val Acc</li>
              <li>EfficientNet-B0: 87.93% Val Acc</li>
            </ul>
          </div>

          {/* Col 4: Engineering Disclaimer */}
          <div className="space-y-2">
            <h4 className="font-semibold text-white uppercase tracking-wider text-[11px]">
              Engineering Disclaimer
            </h4>
            <p className="text-[11px] leading-relaxed text-slate-400">
              SolarMind AI is an automated decision-support indicator. AI image predictions and simulated metrics do not constitute certified electrical diagnosis or equipment warranty authorization.
            </p>
          </div>
        </div>

        {/* Contact: the developer's own name and reachable details, written so a visitor can copy them. */}
        <div className="pt-8 mt-8 border-t border-solar-navy-border/50 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-4 gap-y-1.5 text-[13px]">
            <span className="font-bold text-white">Hady Sleam</span>
            <a
              href="tel:+201008236359"
              className="text-solar-teal hover:text-white hover:underline font-mono"
              dir="ltr"
            >
              +20 100 823 6359
            </a>
            <a
              href="mailto:hadysleam@gmail.com"
              className="text-slate-300 hover:text-white hover:underline"
            >
              hadysleam@gmail.com
            </a>
          </div>
          <span className="text-[11px] text-slate-400">Built and maintained by Hady Sleam</span>
        </div>

        <div className="pt-6 mt-6 border-t border-solar-navy-border/50 flex flex-col sm:flex-row items-center justify-between gap-4 text-[11px]">
          <p>© {new Date().getFullYear()} SolarMind AI Engineering Platform. All rights reserved.</p>
          <div className="flex items-center gap-4">
            <span className="text-slate-400">Bilingual Support: English & العربية (RTL)</span>
            <span className="text-solar-teal">Monorepo: React + Node.js + Python FastAPI</span>
          </div>
        </div>
      </div>
    </footer>
  );
};
