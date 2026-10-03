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
import type { VehicleColor } from '../../types/api';
import './InventoryItem.css';

interface Props {
  imageUrl?: string | null;
  bodyType?: string | null;
  vehicleId: string;
  name: string;
  lifecycleStatus?: string;
  variantCount: number;
  minPrice: number | null;
  seats: number | null;
  rangeKm: number | null;
  colors?: VehicleColor[];
  compareMode?: boolean;
  selected?: boolean;
  onToggleCompare?: () => void;
  compareDisabled?: boolean;
}

export function InventoryItem({
  imageUrl,
  bodyType,
  vehicleId,
  name,
  lifecycleStatus,
  variantCount,
  minPrice,
  seats,
  rangeKm,
  colors,
  compareMode,
  selected,
  onToggleCompare,
  compareDisabled,
}: Props) {
  const { t } = useTranslation();
  const lifecycleLabels: Record<string, string> = {
    CURRENT: 'Đang mở bán', UPCOMING: 'Sắp mở bán', HISTORICAL_REFERENCE: 'Mẫu tham khảo',
    SPECIAL_ORDER: 'Đặt hàng riêng', ANNOUNCED: 'Sắp mở bán',
  };
  const meta = [
    bodyType,
    variantCount > 0 ? t('catalog.variants', { n: variantCount }) : 'Thông tin phiên bản đang cập nhật',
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
        {compareMode ? (
          <button
            type="button"
            className={`inv-item__select-image${selected ? ' is-selected' : ''}`}
            aria-pressed={!!selected}
            aria-label={`${selected ? t('catalog.cancelCompare') : t('catalog.compare')}: ${name}`}
            onClick={onToggleCompare}
            disabled={compareDisabled}
          >
            <VehicleImage vehicleId={vehicleId} name={name} backendAssets={imageUrl ? [{ url: imageUrl, is_primary: true }] : undefined} className="inv-item__photo" />
            <span className="inv-item__select-mark" aria-hidden="true">{selected ? '✓' : '+'}</span>
          </button>
        ) : (
          <>
            <Link to={`/vehicles/${vehicleId}`} aria-label={name}>
              <VehicleImage vehicleId={vehicleId} name={name} backendAssets={imageUrl ? [{ url: imageUrl, is_primary: true }] : undefined} className="inv-item__photo" />
            </Link>
            <Link to={`/vehicles/${vehicleId}`} className="inv-item__arrow" aria-label={name}>
              <span aria-hidden="true">→</span>
            </Link>
          </>
        )}
      </div>
      <div className="inv-item__rows">
        {lifecycleStatus && (
          <span className={`inv-item__status inv-item__status--${lifecycleStatus.toLowerCase()}`}>{lifecycleLabels[lifecycleStatus] ?? lifecycleStatus}</span>
        )}
        <div className="inv-item__row1">
          <h3 className="inv-item__name">{name}</h3>
          <span className="inv-item__price tnum">{minPrice !== null ? `${t('common.priceFrom')} ${formatPriceVnd(minPrice)}` : t('common.notAnnounced')}</span>
        </div>
        <p className="inv-item__meta">{meta}</p>
        {colors && colors.length > 0 && (
          <ul className="inv-item__colors" aria-label={t('vehicle.colors', { defaultValue: 'Màu sắc' })}>
            {colors.slice(0, 7).map((c) => (
              <li key={c.id} title={c.name} aria-label={c.name}>
                <span aria-hidden="true" style={{ ...(c.hex ? { background: c.hex } : {}), ...(c.image_url ? { backgroundImage: `url("${c.image_url}")`, backgroundSize: 'cover' } : {}) }} />
                <span className="inv-item__color-name">{c.name}</span>
              </li>
            ))}
            {colors.length > 7 && (
              <li className="inv-item__colors-more" aria-hidden="true">+{colors.length - 7}</li>
            )}
          </ul>
        )}
      </div>
    </motion.article>
  );
}
