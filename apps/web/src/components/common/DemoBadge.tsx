import React from 'react';
import { useLanguage } from '../../context/LanguageContext';

interface DemoBadgeProps {
  type?: 'demo' | 'simulated' | 'measured' | 'verified';
  className?: string;
  size?: 'sm' | 'md';
}

export const DemoBadge: React.FC<DemoBadgeProps> = ({
  type = 'demo',
  className = '',
  size = 'sm',
}) => {
  const { t } = useLanguage();

  const styles = {
    demo: 'bg-solar-amber/15 text-solar-amber border-solar-amber/30',
    simulated: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
    measured: 'bg-solar-teal/15 text-solar-teal border-solar-teal/30',
    verified: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  };

  const labels = {
    demo: t('demoData'),
    simulated: t('simulatedTelemetry'),
    measured: t('measuredTelemetry'),
    verified: t('verifiedResult'),
  };

  const sizeStyle = size === 'sm' ? 'text-xs px-2 py-0.5' : 'text-xs px-2.5 py-1';

  return (
    <span
      className={`inline-flex items-center gap-1.5 font-medium rounded-full border ${styles[type]} ${sizeStyle} ${className}`}
      title={type === 'demo' ? 'Explicitly tagged demonstration data' : 'Verified telemetry record'}
    >
      <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse" />
      {labels[type]}
    </span>
  );
};
