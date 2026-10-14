/**
 * The car a booking or consultation form is about, shown beside the form: the
 * same signature-paint card image as the catalog (contained, never cropped),
 * the model and trim, and its price, seats and range. Without a choice it
 * shows an empty frame that asks for one.
 */
import { catalogImageFor, formatRange, formatSeats, formatVND } from '../../lib/media';
import type { VariantSummary, VehicleSummary } from '../../types/api';
import { VehicleImage } from './VehicleImage';
import './SelectedVehicleCard.css';

export function SelectedVehicleCard({ vehicle, variant, label = 'Xe bạn chọn' }: {
  vehicle?: VehicleSummary | null;
  variant?: VariantSummary | null;
  label?: string;
}) {
  if (!vehicle) {
    return (
      <div className="selcar selcar--empty">
        <span className="selcar__empty-mark" aria-hidden="true">
          <svg viewBox="0 0 48 24" width="56" height="28" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M4 17h40M8 17l4-7c1-2 3-3 5-3h12c2 0 4 1 5 2l6 5c2 0 4 1 4 3M13 17a3 3 0 1 0 6 0M31 17a3 3 0 1 0 6 0" /></svg>
        </span>
        <p>Chọn mẫu xe và phiên bản để xem trước tại đây.</p>
      </div>
    );
  }
  const image = catalogImageFor(vehicle.id, vehicle.primary_image_url);
  const prices = vehicle.variants.map((v) => v.price_vnd).filter((p) => p > 0);
  const price = variant?.price_vnd ?? (prices.length ? Math.min(...prices) : null);
  const trim = variant ? variant.name.replace(new RegExp(`^${vehicle.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*`, 'i'), '') || variant.name : null;
  return (
    <article className="selcar" aria-label={`${label}: ${vehicle.name}${trim ? ` ${trim}` : ''}`}>
      <div className="selcar__stage">
        <VehicleImage
          key={vehicle.id}
          vehicleId={vehicle.id}
          name={vehicle.name}
          backendAssets={image ? [{ url: image, is_primary: true }] : undefined}
          className="selcar__photo"
        />
      </div>
      <div className="selcar__body">
        <span className="selcar__eyebrow">{label}</span>
        <h2 className="selcar__name">{vehicle.name}</h2>
        <p className="selcar__trim">{trim ? `Phiên bản ${trim}` : 'Chưa chọn phiên bản'}</p>
        <dl className="selcar__facts">
          {price ? <div><dt>{variant ? 'Giá niêm yết' : 'Giá từ'}</dt><dd>{formatVND(price)}</dd></div> : null}
          {variant?.seat_count ? <div><dt>Số chỗ</dt><dd>{formatSeats(variant.seat_count)}</dd></div> : null}
          {variant?.range_km ? <div><dt>Tầm hoạt động</dt><dd>{formatRange(variant.range_km)}</dd></div> : null}
        </dl>
      </div>
    </article>
  );
}
