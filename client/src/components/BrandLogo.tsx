import optimLogo from '../assets/optim_logo_light.png';
import optimEyeIcon from '../assets/optim_eye_icon.png';

interface BrandLogoProps {
  compact?: boolean;
  /** Larger size for the sign-in screens. */
  light?: boolean;
}

export function BrandLogo({ compact = false, light = false }: BrandLogoProps) {
  return (
    <div className="inline-flex select-none items-center">
      <img
        src={compact ? optimEyeIcon : optimLogo}
        alt="Optim"
        className={
          compact
            ? 'h-10 w-10 object-contain'
            : light
              ? 'h-20 w-auto lg:h-24'
              : 'h-11 w-auto'
        }
      />
    </div>
  );
}