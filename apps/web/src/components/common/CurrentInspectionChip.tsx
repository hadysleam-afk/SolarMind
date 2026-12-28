import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Camera } from 'lucide-react';
import { useInspectionDraft } from '../../lib/inspectionDraft';
import { useLanguage } from '../../context/LanguageContext';

/**
 * The photo the visitor uploaded, kept on screen while they move between sections.
 *
 * It appears only once an image has been uploaded, and never on the studio itself, where
 * that same photo is already the largest thing on the page. Clicking it goes back to the
 * studio with the draft intact.
 */
export const CurrentInspectionChip: React.FC = () => {
  const { previewUrl, fileName, result } = useInspectionDraft();
  const { t } = useLanguage();
  const location = useLocation();

  if (!previewUrl || location.pathname.startsWith('/studio')) {
    return null;
  }

  return (
    <Link
      to="/studio"
      title={t('draftChipTitle')}
      aria-label={t('draftChipTitle')}
      className="fixed bottom-3 left-3 z-40 flex items-center gap-2 rounded-full border border-solar-teal/40 bg-solar-navy-deep/90 p-1 pe-3 shadow-lg backdrop-blur transition-all hover:-translate-y-0.5 hover:border-solar-teal/70 motion-reduce:transform-none motion-reduce:transition-none"
    >
      <img
        src={previewUrl}
        alt={fileName || t('draftChipTitle')}
        className="h-9 w-9 rounded-full object-cover ring-1 ring-solar-teal/30"
      />
      <span className="hidden flex-col leading-tight text-start sm:flex">
        <span className="text-[10px] font-bold text-white">{t('draftChipLabel')}</span>
        <span className={`text-[10px] ${result ? 'text-solar-teal' : 'text-slate-400'}`}>
          {result ? t('draftChipHasResult') : t('draftChipNoResult')}
        </span>
      </span>
      <Camera className="h-3.5 w-3.5 text-solar-teal sm:hidden" aria-hidden="true" />
    </Link>
  );
};
