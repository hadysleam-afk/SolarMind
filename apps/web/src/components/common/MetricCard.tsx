import React from 'react';
import { DemoBadge } from './DemoBadge';

interface MetricCardProps {
  title: string;
  value: string | number;
  unit?: string;
  subtitle?: string;
  icon?: React.ReactNode;
  badge?: 'demo' | 'simulated' | 'measured' | 'verified';
  trend?: {
    value: string;
    isPositive?: boolean;
  };
  className?: string;
}

export const MetricCard: React.FC<MetricCardProps> = ({
  title,
  value,
  unit,
  subtitle,
  icon,
  badge,
  trend,
  className = '',
}) => {
  return (
    <div
      className={`glass-panel rounded-xl p-5 relative overflow-hidden transition-all duration-200 hover:border-solar-teal/40 ${className}`}
    >
      <div className="flex items-start justify-between">
        <div className="space-y-1">
          <p className="text-xs font-medium text-slate-400 tracking-wide uppercase">{title}</p>
          <div className="pt-1">
            <span dir="ltr" className="inline-flex items-baseline gap-1.5">
              <span className="text-2xl font-bold tracking-tight text-white">{value}</span>
              {unit && <span className="text-sm font-semibold text-solar-teal">{unit}</span>}
            </span>
          </div>
        </div>
        {icon && (
          <div className="p-2.5 rounded-lg bg-solar-navy-light text-solar-teal border border-solar-navy-border">
            {icon}
          </div>
        )}
      </div>

      <div className="mt-3 pt-3 border-t border-solar-navy-border/60 flex items-center justify-between text-xs">
        {subtitle && <span className="text-slate-400">{subtitle}</span>}
        {trend && (
          <span
            className={`font-medium ${trend.isPositive ? 'text-emerald-400' : 'text-rose-400'}`}
          >
            {trend.value}
          </span>
        )}
        {badge && <DemoBadge type={badge} size="sm" />}
      </div>
    </div>
  );
};
