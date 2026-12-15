import type { ReactNode } from 'react';

type Tone = 'healthy' | 'warning' | 'danger' | 'neutral' | 'brand' | 'teal';

const TONE_CLASSES: Record<Tone, string> = {
  healthy: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20',
  warning: 'bg-amber-50 text-amber-700 ring-1 ring-amber-600/20',
  danger: 'bg-rose-50 text-rose-700 ring-1 ring-rose-600/20',
  neutral: 'bg-slate-100 text-slate-700 ring-1 ring-slate-500/20',
  brand: 'bg-blue-50 text-blue-700 ring-1 ring-blue-600/20',
  teal: 'bg-teal-50 text-teal-700 ring-1 ring-teal-600/20',
};

interface BadgeProps {
  tone?: Tone;
  children: ReactNode;
  className?: string;
}

export function Badge({ tone = 'neutral', children, className = '' }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${TONE_CLASSES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

