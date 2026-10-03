/** Grounded vehicle visual with explicit fallback chain. */
import { useEffect, useState } from 'react';
import { primaryAssetUrl, vehicleImageFor } from '../../lib/media';

interface Props {
  vehicleId: string;
  name: string;
  backendAssets?: Array<{ url: string; is_primary?: boolean }>;
  className?: string;
}

export function VehicleImage({ vehicleId, name, backendAssets, className }: Props) {
  const backendSrc = primaryAssetUrl(backendAssets);
  const localSrc = vehicleImageFor(vehicleId);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  useEffect(() => setFailedSrc(null), [backendSrc, localSrc]);
  const src = vehicleId === 'vfe34' && localSrc && failedSrc !== localSrc
    ? localSrc
    : backendSrc && failedSrc !== backendSrc
    ? backendSrc
    : localSrc && failedSrc !== localSrc
      ? localSrc
      : null;

  if (!src) {
    return (
      <div className={`vehicle-image vehicle-image--placeholder ${className ?? ''}`} role="img" aria-label={name}>
        <span aria-hidden="true">VF</span>
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={name}
      loading="lazy"
      className={`vehicle-image ${className ?? ''}`}
      onError={() => setFailedSrc(src)}
    />
  );
}
