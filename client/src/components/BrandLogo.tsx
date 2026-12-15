import { Eye } from 'lucide-react';

interface BrandLogoProps {
  compact?: boolean;
  light?: boolean;
}

export function BrandLogo({ compact = false, light = false }: BrandLogoProps) {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <div
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
          light
            ? 'bg-white/15 text-white ring-1 ring-white/25'
            : 'bg-gradient-to-br from-blue-600 to-teal-600 text-white shadow-sm'
        }`}
      >
        <Eye className="h-5 w-5" />
      </div>
      {!compact && (
        <div className="leading-tight">
          <span
            className={`block font-display text-lg font-bold tracking-tight ${
              light ? 'text-white' : 'text-slate-900'
            }`}
          >
            Optim
          </span>
          <span
            className={`block text-[11px] font-medium ${
              light ? 'text-blue-100' : 'text-slate-500'
            }`}
          >
            Glaucoma Screening AI
          </span>
        </div>
      )}
    </div>
  );
}

