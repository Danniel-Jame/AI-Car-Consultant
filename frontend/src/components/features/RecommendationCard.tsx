/**
 * RecommendationCard — AI-suggested vehicle in chat panel
 * Compact, single-tap, with match reasons and trade-offs
 */

import { motion } from 'framer-motion';
import { Pill } from '../ui/Pill';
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
  const name = rec.vehicleName ?? rec.vehicle_id.replace('vehicle_', 'VF').toUpperCase();
  return (
    <motion.button
      className={cn('vf-rec', className)}
      onClick={onClick}
      initial={{ opacity: 0, x: 16 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: index * 0.08, duration: 0.32 }}
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.985 }}
    >
      <div className="vf-rec__head">
        <div className="vf-rec__rank">{index + 1}</div>
        <div className="vf-rec__heading">
          <div className="vf-rec__name">{name}</div>
          <div className="vf-rec__price">{formatPrice(rec.price_vnd)}</div>
        </div>
      </div>

      <div className="vf-rec__specs">
        <span className="vf-rec__spec">
          <span className="vf-rec__spec-icon">👥</span>
          {rec.seat_count} chỗ
        </span>
        {rec.range_km && (
          <span className="vf-rec__spec">
            <span className="vf-rec__spec-icon">⚡</span>
            {rec.range_km} km
          </span>
        )}
      </div>

      {rec.match_reasons && rec.match_reasons.length > 0 && (
        <div className="vf-rec__reasons">
          {rec.match_reasons.slice(0, 2).map((r, i) => (
            <Pill key={i} variant="green" size="sm" icon={<span>✓</span>}>
              {r}
            </Pill>
          ))}
        </div>
      )}

      {rec.trade_offs && rec.trade_offs[0] && (
        <div className="vf-rec__tradeoff">↻ {rec.trade_offs[0]}</div>
      )}

      <div className="vf-rec__cta">Xem chi tiết →</div>
    </motion.button>
  );
};
