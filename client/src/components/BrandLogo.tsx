import optimLogo from '../assets/optim_logo_light.png';

interface BrandLogoProps {
  compact?: boolean;
  /** Larger size for the sign-in screens. */
  light?: boolean;
}

export function BrandLogo({ compact = false, light = false }: BrandLogoProps) {
  return (
    <div className="inline-flex select-none items-center">
      <img
        src={optimLogo}
        alt="Optim"
        className={
          compact
            ? 'h-10 w-12 object-cover object-left' // eye mark only
            : light
              ? 'h-20 w-auto lg:h-24'
              : 'h-11 w-auto'
        }
      />
    </div>
  );
}