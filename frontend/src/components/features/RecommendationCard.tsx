/**
 * RecommendationCard — vehicle suggested by the AI concierge inside the chat.
 * Light showroom plate for the car, model + exact variant name, price, key specs,
 * why it matches and the main trade-off. Every text line wraps; nothing overflows.
 */

import { motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { vehicleImageFor } from '../../lib/media';
import { formatDistanceKm, toUILang } from '../../lib/format';
import { cn } from '../../lib/cn';
import './RecommendationCard.css';

export interface RecommendationCardData {
  vehicle_id: string;
  variant_id: string;
  vehicleName?: string;
  variantName?: string;
  price_vnd: number;
  seat_count: number;
  range_km?: number;
  match_reasons?: string[];
  trade_offs?: string[];
}

export interface RecommendationCardProps {
  rec: RecommendationCardData;
  index: number;
  onClick: () => void;
  formatPrice: (v: number) => string;
  className?: string;
}

export const RecommendationCard = ({
  rec,
  index,
  onClick,
  formatPrice,
  className,
}: RecommendationCardProps) => {
  const { t, i18n } = useTranslation();
  const lang = toUILang(i18n.language);
  const cleanId = rec.vehicle_id.toLowerCase().replace(/^vehicle_/, '').trim();
  const imageUrl = vehicleImageFor(cleanId) || vehicleImageFor(rec.vehicle_id) || `/vehicles/${cleanId}.webp`;

  const name =
    rec.vehicleName ??
    cleanId
      .split('_')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ')
      .replace(/^Vf/, 'VF ');
  // The variant line keeps two versions of the same model apart (e.g. two Herio Green).
  const variant = rec.variantName && rec.variantName !== name ? rec.variantName : null;
  const reasons = (rec.match_reasons ?? []).filter(Boolean).slice(0, 2);
  const tradeOff = rec.trade_offs?.find(Boolean);

  return (
    <motion.button
      type="button"
      className={cn('vf-rec', index === 0 && 'vf-rec--top', className)}
      onClick={onClick}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.06, duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
      whileTap={{ scale: 0.985 }}
    >
      <div className="vf-rec__media">
        <span className="vf-rec__rank">
          {index === 0 ? 'Phù hợp nhất' : `Gợi ý #${index + 1}`}
        </span>
        <img
          src={imageUrl}
          alt=""
          className="vf-rec__img"
          loading="lazy"
          decoding="async"
          onError={(e) => {
            e.currentTarget.style.visibility = 'hidden';
          }}
        />
      </div>

      <div className="vf-rec__info">
        <div className="vf-rec__title">
          <div className="vf-rec__name">{name}</div>
          {variant && <div className="vf-rec__variant">{variant}</div>}
        </div>

        <div className="vf-rec__price-row">
          <span className="vf-rec__price-label">{t('common.priceFrom')}</span>
          <span className="vf-rec__price">{formatPrice(rec.price_vnd)}</span>
        </div>

        <ul className="vf-rec__specs" aria-label={t('vehicle.specs')}>
          <li>{t('catalog.seatsExact', { v: rec.seat_count })}</li>
          {rec.range_km ? <li>{formatDistanceKm(rec.range_km, lang)}</li> : null}
          <li>Thuần điện</li>
        </ul>

        {reasons.length > 0 && (
          <ul className="vf-rec__reasons">
            {reasons.map((reason, i) => (
              <li key={i}>
                <svg viewBox="0 0 16 16" aria-hidden="true" className="vf-rec__tick">
                  <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span>{reason}</span>
              </li>
            ))}
          </ul>
        )}

        {tradeOff && (
          <p className="vf-rec__tradeoff">
            <span aria-hidden="true">!</span>
            {tradeOff}
          </p>
        )}

        <div className="vf-rec__cta">
          <span>Xem chi tiết phiên bản</span>
          <svg className="vf-rec__arrow" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M6 3L11 8L6 13" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      </div>
    </motion.button>
  );
};
