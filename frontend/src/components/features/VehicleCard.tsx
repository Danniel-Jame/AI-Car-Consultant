/**
 * VehicleCard — premium vehicle showcase card
 * Variants: default | compact
 * Supports compare-mode selection overlay
 *
 * Editorial layout inspired by VinFast VF official + Mercedes-Benz EQ
 */

import { motion } from 'framer-motion';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Pill } from '../ui/Pill';
import { cn } from '../../lib/cn';
import './VehicleCard.css';

export interface VehicleCardData {
  id: string;
  name: string;
  segment: string;
  accentColor?: string;
  minPrice: number;
  maxPrice: number;
  seatCount: number;
  rangeKm?: number;
  variantCount: number;
}

export interface VehicleCardProps {
  vehicle: VehicleCardData;
  formatPrice: (v: number) => string;
  compareMode?: boolean;
  isSelected?: boolean;
  onClick?: () => void;
  onToggleCompare?: () => void;
  className?: string;
}

export const VehicleCard = ({
  vehicle,
  formatPrice,
  compareMode,
  isSelected,
  onClick,
  onToggleCompare,
  className,
}: VehicleCardProps) => {
  const accent = vehicle.accentColor ?? 'var(--vf-blue-500)';

  return (
    <Card
      interactive
      accentColor={accent}
      padding="none"
      className={cn('vf-vcard', compareMode && 'vf-vcard--compare', isSelected && 'is-selected', className)}
      onClick={compareMode ? onToggleCompare : onClick}
    >
      {/* Visual area — abstract automotive silhouette */}
      <div className="vf-vcard__visual" style={{ '--vf-vcard-accent': accent } as React.CSSProperties}>
        <div className="vf-vcard__stage">
          <div className="vf-vcard__car">
            <span className="vf-vcard__badge">{vehicle.name.split(' ').pop()}</span>
          </div>
        </div>
        <div className="vf-vcard__floor"></div>
        {compareMode && (
          <div className={cn('vf-vcard__check', isSelected && 'is-checked')}>
            {isSelected && (
              <svg viewBox="0 0 16 16" fill="none">
                <path
                  d="M3 8l3.5 3.5L13 5"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            )}
          </div>
        )}
      </div>

      {/* Info */}
      <div className="vf-vcard__body">
        <div className="vf-vcard__head">
          <h3 className="vf-vcard__name">{vehicle.name}</h3>
          <Pill variant="neutral" size="sm">
            {vehicle.segment}
          </Pill>
        </div>

        <div className="vf-vcard__specs">
          <div className="vf-vcard__spec">
            <span className="vf-vcard__spec-label">Giá từ</span>
            <div className="vf-vcard__spec-value">
              <span className="vf-vcard__price">{formatPrice(vehicle.minPrice)}</span>
              {vehicle.minPrice !== vehicle.maxPrice && (
                <span className="vf-vcard__price-tail">— {formatPrice(vehicle.maxPrice)}</span>
              )}
            </div>
          </div>
          <div className="vf-vcard__spec">
            <span className="vf-vcard__spec-label">Số chỗ</span>
            <span className="vf-vcard__spec-value">{vehicle.seatCount}</span>
          </div>
          {vehicle.rangeKm && (
            <div className="vf-vcard__spec">
              <span className="vf-vcard__spec-label">Tầm hoạt động</span>
              <span className="vf-vcard__spec-value">{vehicle.rangeKm} km</span>
            </div>
          )}
        </div>

        {vehicle.variantCount > 1 && (
          <div className="vf-vcard__meta">
            <span className="vf-vcard__variants">{vehicle.variantCount} phiên bản</span>
          </div>
        )}

        <div className="vf-vcard__actions">
          {compareMode ? (
            <Button
              variant={isSelected ? 'secondary' : 'primary'}
              size="sm"
              fullWidth
              onClick={(e) => {
                e.stopPropagation();
                onToggleCompare?.();
              }}
            >
              {isSelected ? 'Bỏ chọn' : 'Chọn so sánh'}
            </Button>
          ) : (
            <Button variant="primary" size="md" fullWidth>
              Khám phá chi tiết →
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
};
