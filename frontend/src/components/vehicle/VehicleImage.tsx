/** Grounded vehicle visual with explicit fallback chain. */
import { useState } from 'react';
import { primaryAssetUrl, vehicleImageFor } from '../../lib/media';

interface Props {
  vehicleId: string;
  name: string;
  backendAssets?: Array<{ url: string; is_primary?: boolean }>;
  className?: string;
}

export function VehicleImage({ vehicleId, name, backendAssets, className }: Props) {
  const [failed, setFailed] = useState(false);
  const src = !failed ? primaryAssetUrl(backendAssets) ?? vehicleImageFor(vehicleId) : null;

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
      onError={() => setFailed(true)}
    />
  );
}
