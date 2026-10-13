/**
 * Vera — the showroom's AI concierge. Her mark is the site's own brushed-silver
 * winged-V emblem on a porcelain disc, so the chat and the header read as one brand.
 */
import { VinFastEmblem } from '../layout/BrandLogo';

export const CONCIERGE_NAME = 'Vera';

export function ConciergeMark({ size = 36, className = '' }: { size?: number; className?: string }) {
  return (
    <span
      className={`vera-mark ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <VinFastEmblem size={Math.round(size * 0.5)} />
    </span>
  );
}
