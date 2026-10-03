/**
 * VehiclePickerGrid — canonical visual vehicle/variant selector.
 *
 * Card-first grid (3 per row on desktop) shared by Compare selection and
 * the cost-estimator vehicle step. Compact filter chips/dropdowns only;
 * selection is staged by the parent and applied through one CTA.
 */
import { useTranslation } from 'react-i18next';
import { VehicleImage } from '../vehicle/VehicleImage';
import { Button } from '../ui/Button';
import { bodyTypeVi } from '../../lib/catalogLabels';
import './VehiclePickerGrid.css';

export interface PickerItem {
  id: string;
  vehicleId: string;
  vehicleName: string;
  name: string;
  price_vnd: number | null;
  bodyType?: string | null;
  seat_count?: number | null;
  imageUrl?: string | null;
}

export interface PickerFilters {
  query: string;
  body: string;
  seats: string;
  maxPrice: string;
}

interface Props {
  items: PickerItem[];
  selected: string[];
  max?: number;
  loading?: boolean;
  filters: PickerFilters;
  onFiltersChange: (next: PickerFilters) => void;
  bodyTypes: string[];
  seatCounts: Array<number | string>;
  maxPriceBound?: number | null;
  showCta?: boolean;
  ctaDisabled?: boolean;
  /** Single-select replace mode (cost estimator): cards never disable, click switches. */
  single?: boolean;
  onToggle: (id: string) => void;
  onConfirm?: () => void;
  labelledBy?: string;
}

export function VehiclePickerGrid({
  items,
  selected,
  max = 3,
  loading = false,
  filters,
  onFiltersChange,
  bodyTypes,
  seatCounts,
  maxPriceBound,
  showCta = true,
  ctaDisabled,
  single = false,
  onToggle,
  onConfirm,
  labelledBy,
}: Props) {
  const { t } = useTranslation();
  const set = (patch: Partial<PickerFilters>) => onFiltersChange({ ...filters, ...patch });
  const disabled = ctaDisabled ?? selected.length < 2;
  const normalize = (value: string) => value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '');
  const query = normalize(filters.query.trim());
  const filteredItems = items.filter((item) => {
    const matchesQuery = !query || normalize(`${item.vehicleName} ${item.name} ${item.vehicleId}`).includes(query);
    const matchesBody = !filters.body || item.bodyType === filters.body;
    const matchesSeats = !filters.seats || item.seat_count === Number(filters.seats);
    const matchesPrice = !filters.maxPrice || (item.price_vnd != null && item.price_vnd <= Number(filters.maxPrice));
    return matchesQuery && matchesBody && matchesSeats && matchesPrice;
  });

  return (
    <div className="vpc" aria-label={labelledBy ?? t('compare.pickerTitle', { defaultValue: 'Chọn xe để so sánh' })}>
      <div className="vpc__filters">
        <label className="vpc__filter">
          <span>{t('compare.search', { defaultValue: 'Tìm mẫu xe' })}</span>
          <input
            id="vpc-search"
            type="search"
            value={filters.query}
            maxLength={60}
            onChange={(e) => set({ query: e.target.value })}
            placeholder="VF 8…"
          />
        </label>
        <label className="vpc__filter">
          <span>{t('compare.bodyType', { defaultValue: 'Kiểu thân xe' })}</span>
          <select value={filters.body} onChange={(e) => set({ body: e.target.value })} aria-label={t('compare.bodyType', { defaultValue: 'Kiểu thân xe' })}>
            <option value="">{t('compare.all', { defaultValue: 'Tất cả' })}</option>
            {bodyTypes.map((b) => (
              <option key={b} value={b}>{bodyTypeVi(b)}</option>
            ))}
          </select>
        </label>
        <label className="vpc__filter">
          <span>{t('compare.seats', { defaultValue: 'Số chỗ' })}</span>
          <select value={filters.seats} onChange={(e) => set({ seats: e.target.value })} aria-label={t('compare.seats', { defaultValue: 'Số chỗ' })}>
            <option value="">{t('compare.all', { defaultValue: 'Tất cả' })}</option>
            {seatCounts.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </label>
        <label className="vpc__filter">
          <span>{t('compare.maxPrice', { defaultValue: 'Giá tối đa' })}</span>
          <select value={filters.maxPrice} onChange={(e) => set({ maxPrice: e.target.value })} aria-label={t('compare.maxPrice', { defaultValue: 'Giá tối đa' })}>
            <option value="">{t('compare.all', { defaultValue: 'Tất cả' })}</option>
            {[500_000_000, 900_000_000, 1_200_000_000]
              .filter((v) => maxPriceBound == null || v <= maxPriceBound)
              .map((v) => (
                <option key={v} value={v}>≤ {(v / 1_000_000).toLocaleString('vi-VN')} tr</option>
              ))}
          </select>
        </label>
      </div>
      <div className="vpc__grid" role="listbox" aria-multiselectable="true">
        {filteredItems.map((x) => {
          const staged = selected.includes(x.id);
          const full = !single && !staged && selected.length >= max;
          return (
            <button
              key={x.id}
              type="button"
              role="option"
              aria-selected={staged}
              aria-label={`${x.vehicleName} ${x.name}`}
              disabled={full}
              onClick={() => onToggle(x.id)}
              className={`vpc__card${staged ? ' is-selected' : ''}`}
            >
              <span className="vpc__image">
                <VehicleImage
                  vehicleId={x.vehicleId}
                  name={x.name}
                  backendAssets={x.imageUrl ? [{ url: x.imageUrl, is_primary: true }] : undefined}
                />
                <span className="vpc__mark" aria-hidden="true">{staged ? '✓' : '+'}</span>
              </span>
              <strong>{x.vehicleName}</strong>
              <span className="vpc__variant">{x.name}</span>
              <span className="vpc__price">
                {typeof x.price_vnd === 'number'
                  ? `${x.price_vnd.toLocaleString('vi-VN')} ₫`
                  : t('compare.unknownPrice', { defaultValue: 'Chưa có thông tin' })}
              </span>
              <span className="vpc__meta">
                {[x.bodyType, x.seat_count != null ? `${x.seat_count} chỗ` : null].filter(Boolean).join(' · ') ||
                  t('compare.unknownPrice', { defaultValue: 'Chưa có thông tin' })}
              </span>
            </button>
          );
        })}
      </div>
      {loading && <p className="vpc__loading">{t('compare.loading')}</p>}
      {filteredItems.length === 0 && !loading && <p>{t('catalog.empty', { defaultValue: 'Không tìm thấy xe phù hợp.' })}</p>}
      {showCta && (
        <div className="vpc__cta">
          <Button variant="primary" size="lg" disabled={disabled} onClick={onConfirm}>
            {t('compare.compareCta', { defaultValue: 'So sánh' })}
          </Button>
        </div>
      )}
    </div>
  );
}
