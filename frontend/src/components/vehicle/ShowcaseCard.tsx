/**
 * ShowcaseCard — reference-style image card: media, name, meta, price,
 * arrow overlay. Fixed geometry; CTA never shifts.
 */
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { VehicleImage } from './VehicleImage';
import { formatPriceVnd } from '../../lib/format';
import { catalogImageFor } from '../../lib/media';
import './ShowcaseCard.css';

interface Props {
  vehicleId: string;
  name: string;
  variantCount: number;
  minPrice: number | null;
  rangeKm?: number | null;
}

export function ShowcaseCard({ vehicleId, name, variantCount, minPrice, rangeKm }: Props) {
  return (
    <motion.div whileHover={{ y: -4 }} transition={{ duration: 0.3, ease: [0.2, 0, 0, 1] }}>
      <Link to={`/vehicles/${vehicleId}`} className="showcase" aria-label={`Xem chi tiết ${name}`}>
        <span className="showcase__media">
          <VehicleImage vehicleId={vehicleId} name={name} backendAssets={[{ url: catalogImageFor(vehicleId) ?? '', is_primary: true }].filter((a) => a.url)} />
          <span className="showcase__arrow" aria-hidden="true">→</span>
        </span>
        <span className="showcase__body">
          <span className="showcase__name">{name}</span>
          <span className="showcase__meta">
            {variantCount} phiên bản
            {rangeKm ? ` · ${Math.round(rangeKm)} km` : ''}
          </span>
          <span className="showcase__price tnum">
            {minPrice !== null ? `Từ ${formatPriceVnd(minPrice)}` : 'Chưa công bố'}
          </span>
        </span>
      </Link>
    </motion.div>
  );
}
