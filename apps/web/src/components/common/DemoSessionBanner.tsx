import React from 'react';
import { Link } from 'react-router-dom';
import { CalendarClock, Eye, Lock } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

/**
 * Sits above any page a visitor opens without an account. It says what they are
 * looking at (sample data), that nothing is saved, and where to go to use their
 * own records instead.
 */
export const DemoSessionBanner: React.FC = () => {
  const { t } = useLanguage();

  return (
    <div className="rounded-xl border border-solar-amber/30 bg-solar-amber/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-start gap-2 text-solar-amber">
        <Eye className="w-4 h-4 shrink-0 mt-0.5" />
        <div>
          <p className="text-xs font-bold">{t('demoBannerTitle')}</p>
          <p className="text-[11px] text-solar-amber/80 leading-relaxed">{t('demoBannerBody')}</p>
          <p className="text-[11px] text-solar-amber/90 mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-bold">Hady Sleam</span>
            <a href="tel:+201008236359" className="underline font-mono" dir="ltr">
              +20 100 823 6359
            </a>
            <a href="mailto:hadysleam@gmail.com" className="underline">
              hadysleam@gmail.com
            </a>
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <a
          href="mailto:hadysleam@gmail.com?subject=SolarMind%20-%2015%20minutes%20about%20our%20site"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-solar-teal hover:bg-solar-teal-hover text-white text-[11px] font-bold shadow-glow transition-colors"
        >
          <CalendarClock className="w-3.5 h-3.5" />
          <span>{t('demoBookCall')}</span>
        </a>
        <Link
          to="/settings"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-solar-amber/20 hover:bg-solar-amber/30 text-solar-amber text-[11px] font-bold border border-solar-amber/30 transition-colors"
        >
          <Lock className="w-3.5 h-3.5" />
          <span>{t('signInHere')}</span>
        </Link>
      </div>
    </div>
  );
};
