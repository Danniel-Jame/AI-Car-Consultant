/**
 * InventoryItem — reference-style chromeless vehicle entry: media with
 * overlapping arrow CTA, name/price baseline row, concise meta row.
 * No card shell; the page surface is the background.
 */
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { VehicleImage } from '../vehicle/VehicleImage';
import { formatPriceVnd } from '../../lib/format';
import './InventoryItem.css';

interface Props {
  vehicleId: string;
  name: string;
  variantCount: number;
  minPrice: number | null;
  seats: number | null;
  rangeKm: number | null;
  compareMode?: boolean;
  selected?: boolean;
  onToggleCompare?: () => void;
}

export function InventoryItem({
  vehicleId,
  name,
  variantCount,
  minPrice,
  seats,
  rangeKm,
  compareMode,
  selected,
  onToggleCompare,
}: Props) {
  const { t } = useTranslation();
  const meta = [
    t('catalog.variants', { n: variantCount }),
    seats !== null ? t('catalog.seatsValue', { v: seats }) : null,
    rangeKm !== null ? `${Math.round(rangeKm)} km` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <motion.article
      className="inv-item"
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-40px' }}
      transition={{ duration: 0.45, ease: [0.2, 0, 0, 1] }}
    >
      <div className="inv-item__media">
        <Link to={`/vehicles/${vehicleId}`} aria-label={`${name}`} tabIndex={compareMode ? -1 : 0}>
          <VehicleImage vehicleId={vehicleId} name={name} className="inv-item__photo" />
        </Link>
        {compareMode ? (
          <button
            type="button"
            className={`inv-item__check${selected ? ' is-checked' : ''}`}
            aria-pressed={!!selected}
            aria-label={`${selected ? t('catalog.cancelCompare') : t('catalog.compare')}: ${name}`}
            onClick={onToggleCompare}
          >
            {selected && (
              <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <path d="M3 8l3.5 3.5L13 5" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            )}
          </button>
        ) : (
          <Link to={`/vehicles/${vehicleId}`} className="inv-item__arrow" aria-label={name}>
            <span aria-hidden="true">→</span>
          </Link>
        )}
      </div>
      <div className="inv-item__rows">
        <div className="inv-item__row1">
          <h3 className="inv-item__name">{name}</h3>
          <span className="inv-item__price tnum">{minPrice !== null ? `${t('common.priceFrom')} ${formatPriceVnd(minPrice)}` : t('common.notAnnounced')}</span>
        </div>
        <p className="inv-item__meta">{meta}</p>
      </div>
    </motion.article>
  );
}
