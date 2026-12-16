import optimLogo from '../assets/optim_logo_light.png';

interface BrandLogoProps {
  compact?: boolean;
  /** Larger size for the sign-in screens. */
  light?: boolean;
}

export function BrandLogo({ compact = false, light = false }: BrandLogoProps) {
  return (
    <div className="inline-flex select-none items-center self-start">
      <img
        src={optimLogo}
        alt="Optim"
        className={
          compact
            ? 'h-12 w-14 object-cover object-left' // eye mark only
            : light
              ? 'h-20 w-auto lg:h-24'
              : 'h-12 w-auto'
        }
      />
    </div>
  );
}