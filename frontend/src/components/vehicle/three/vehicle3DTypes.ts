export interface Vehicle3DHotspot {
  part_id: string;
  position: [number, number, number];
  label?: string;
}

export interface Vehicle3DManifest {
  schema_version: string;
  vehicle_id: string;
  available: boolean;
  model_url: string | null;
  poster: string;
  source_url: string | null;
  author: string | null;
  license: string | null;
  hotspots: Vehicle3DHotspot[];
}

export interface Vehicle3DProps {
  manifest: Vehicle3DManifest;
  vehicleId: string;
  vehicleName: string;
  variantId: string;
  variantName: string;
  onFallback: () => void;
  onOpenBrake: () => void;
}
