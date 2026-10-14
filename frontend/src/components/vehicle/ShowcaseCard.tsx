/**
 * ShowcaseCard — reference-style image card: media, name, meta, price,
 * arrow overlay. Fixed geometry; CTA never shifts.
 */
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { VehicleImage } from './VehicleImage';
import { formatDistanceKm, formatPriceVnd, toUILang } from '../../lib/format';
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
  const { t, i18n } = useTranslation();
  const lang = toUILang(i18n.language);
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
            {t('catalog.variants', { n: variantCount })}
            {rangeKm ? ` · ${formatDistanceKm(rangeKm, lang)}` : ''}
          </span>
          <span className="showcase__price tnum">
            {minPrice !== null ? `Từ ${formatPriceVnd(minPrice, lang)}` : t('common.notAnnounced')}
          </span>
        </span>
      </Link>
    </motion.div>
  );
}
