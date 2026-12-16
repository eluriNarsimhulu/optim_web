import optimLogo from '../assets/optim_logo.png';

interface BrandLogoProps {
  compact?: boolean;
  light?: boolean;
}

export function BrandLogo({ compact = false, light = false }: BrandLogoProps) {
  return (
    <div className="inline-flex items-center select-none">
      <img
        src={optimLogo}
        alt="Optim"
        className={
          compact
            ? 'h-8 w-auto max-w-[60px] object-contain'
            : light
              ? 'h-14 w-auto object-contain'
              : 'h-11 w-auto object-contain'
        }
      />
    </div>
  );
}
