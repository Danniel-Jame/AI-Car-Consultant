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
        <span className="vf-rec__ev-badge">⚡ Thuần điện</span>
        <img
          src={imageUrl}
          alt={name}
          className="vf-rec__img"
          loading="lazy"
          onError={(e) => {
            // Show a minimal SVG silhouette instead of breaking
            const parent = (e.currentTarget as HTMLElement).parentElement;
            if (parent) {
              e.currentTarget.style.display = 'none';
              const ph = parent.querySelector('.vf-rec__placeholder') as HTMLElement | null;
              if (ph) ph.style.display = 'flex';
            }
          }}
        />
        {/* SVG placeholder shown when image fails */}
        <div className="vf-rec__placeholder" style={{ display: 'none' }}>
          <svg className="vf-rec__car-svg" viewBox="0 0 120 60" fill="none" xmlns="http://www.w3.org/2000/svg">
            <rect x="10" y="28" width="100" height="22" rx="8" fill="rgba(56,189,248,0.15)" />
            <path d="M20 28 L35 12 L85 12 L100 28" fill="rgba(56,189,248,0.2)" />
            <circle cx="32" cy="52" r="8" fill="rgba(56,189,248,0.3)" />
            <circle cx="88" cy="52" r="8" fill="rgba(56,189,248,0.3)" />
          </svg>
          <span className="vf-rec__placeholder-label">{name}</span>
        </div>
      </div>

      <div className="vf-rec__info">
        <div className="vf-rec__header">
          <div className="vf-rec__name">{name}</div>
          <div className="vf-rec__price-wrap">
            <span className="vf-rec__price-label">Giá từ</span>
            <div className="vf-rec__price">{formatPrice(rec.price_vnd)}</div>
          </div>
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
            EV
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
