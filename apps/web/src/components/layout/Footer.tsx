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
              {t('footTagline')}
            </p>
            <div className="flex items-center gap-2 text-[11px] text-solar-teal">
              <ShieldCheck className="w-4 h-4" />
              <span>{t('footTaxonomy')}</span>
            </div>
          </div>

          {/* Col 2: Scientific Foundations */}
          <div className="space-y-2">
            <h4 className="font-semibold text-white uppercase tracking-wider text-[11px]">
              {t('footScience')}
            </h4>
            <ul className="space-y-1.5 text-slate-400">
              <li>P = V × I ({t('footElectricalPower')})</li>
              <li>P_in = G × A ({t('footRadiantPower')})</li>
              <li>η = (P / P_in) × 100% ({t('footEfficiency')})</li>
              <li>{t('footNoct')}</li>
              <li>{t('footShockley')}</li>
            </ul>
          </div>

          {/* Col 3: Research & External Context */}
          <div className="space-y-2">
            <h4 className="font-semibold text-white uppercase tracking-wider text-[11px]">
              {t('footResearch')}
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
                  <span>{t('footKaggle')}</span>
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
                  <span>{t('footStreamlit')}</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </li>
              {/* Published in the notebook above, not measured on this deployment (model_card.json: external_benchmarks). */}
              <li className="text-slate-500">{t('footBenchmarksNote')}</li>
              <li>{t('footBenchmarkResnet')}</li>
              <li>{t('footBenchmarkEnsemble')}</li>
              <li>{t('footBenchmarkEfficient')}</li>
            </ul>
          </div>

          {/* Col 4: Engineering Disclaimer */}
          <div className="space-y-2">
            <h4 className="font-semibold text-white uppercase tracking-wider text-[11px]">
              {t('footDisclaimerTitle')}
            </h4>
            <p className="text-[11px] leading-relaxed text-slate-400">
              {t('footDisclaimerBody')}
            </p>
          </div>
        </div>

        {/* Contact: the developer's own name and reachable details, written so a visitor can copy them. */}
        <div className="pt-8 mt-8 border-t border-solar-navy-border/50 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-4 gap-y-1.5 text-[13px]">
            {/* The credit lives here, in the footer, instead of floating over the product. */}
            <a
              href="https://hady-portfolio.pages.dev"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border border-solar-teal/30 bg-solar-teal/10 font-bold text-white hover:border-solar-teal/60"
              aria-label="Hady Sleam — developer"
            >
              <span>Hady Sleam</span>
              <span className="text-slate-400" aria-hidden="true">·</span>
              <span className="font-medium text-slate-300">Developer</span>
            </a>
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
          <span className="text-[11px] text-slate-400">{t('footCredit')}</span>
        </div>

        <div className="pt-6 mt-6 border-t border-solar-navy-border/50 flex flex-col sm:flex-row items-center justify-between gap-4 text-[11px]">
          <p>© {new Date().getFullYear()} {t('footRights')}</p>
          <div className="flex items-center gap-4">
            <span className="text-slate-400">{t('footBilingual')}</span>
            <span className="text-solar-teal">{t('footMonorepo')}</span>
          </div>
        </div>
      </div>
    </footer>
  );
};
