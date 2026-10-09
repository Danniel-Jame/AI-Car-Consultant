/**
 * RecommendationCard — Luxury Automotive AI Vehicle Recommendation Card
 * Displays car thumbnail, key specs, smart match tags, and interactive CTA.
 */

import { motion } from 'framer-motion';
import { Pill } from '../ui/Pill';
import { vehicleImageFor } from '../../lib/media';
import { cn } from '../../lib/cn';
import './RecommendationCard.css';

export interface RecommendationCardData {
  vehicle_id: string;
  variant_id: string;
  vehicleName?: string;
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
  const cleanId = rec.vehicle_id.toLowerCase().replace(/^vehicle_/, '').trim();
  const imageUrl = vehicleImageFor(cleanId) || vehicleImageFor(rec.vehicle_id) || `/vehicles/${cleanId}.webp`;
  
  // Format human-friendly name
  const name =
    rec.vehicleName ??
    cleanId
      .split('_')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ')
      .replace(/^Vf/, 'VF ');

  return (
    <motion.button
      type="button"
      className={cn('vf-rec', className)}
      onClick={onClick}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.06, duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
      whileHover={{ y: -3 }}
      whileTap={{ scale: 0.985 }}
    >
      {/* Vehicle Image Banner */}
      <div className="vf-rec__media">
        <div className="vf-rec__glow" />
        <span className="vf-rec__rank-badge">#{index + 1} Phù hợp nhất</span>
        <img
          src={imageUrl}
          alt={name}
          className="vf-rec__img"
          loading="lazy"
          onError={(e) => {
            // Hide image gracefully if unmapped
            (e.currentTarget as HTMLElement).style.display = 'none';
          }}
        />
      </div>

      <div className="vf-rec__info">
        <div className="vf-rec__header">
          <div className="vf-rec__name">{name}</div>
          <div className="vf-rec__price">{formatPrice(rec.price_vnd)}</div>
        </div>

        {/* Specs */}
        <div className="vf-rec__specs">
          <span className="vf-rec__spec">
            <span className="vf-rec__spec-icon" aria-hidden="true">👥</span>
            {rec.seat_count} chỗ
          </span>
          {rec.range_km && (
            <span className="vf-rec__spec">
              <span className="vf-rec__spec-icon" aria-hidden="true">⚡</span>
              {rec.range_km} km
            </span>
          )}
          <span className="vf-rec__spec vf-rec__spec--ev">
            Thuần điện EV
          </span>
        </div>

        {/* Smart Match Reasons */}
        {rec.match_reasons && rec.match_reasons.length > 0 && (
          <div className="vf-rec__reasons">
            {rec.match_reasons.slice(0, 2).map((reason, i) => (
              <Pill key={i} variant="green" size="sm" icon={<span style={{ fontSize: 11 }}>✓</span>}>
                {reason}
              </Pill>
            ))}
          </div>
        )}

        {/* Trade-off notice */}
        {rec.trade_offs && rec.trade_offs[0] && (
          <div className="vf-rec__tradeoff">
            <span className="vf-rec__tradeoff-icon">ℹ</span>
            <span>{rec.trade_offs[0]}</span>
          </div>
        )}

        {/* Bottom CTA */}
        <div className="vf-rec__cta">
          <span>Xem chi tiết cấu hình</span>
          <svg className="vf-rec__arrow" viewBox="0 0 16 16" fill="none">
            <path
              d="M6 3L11 8L6 13"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      </div>
    </motion.button>
  );
};
