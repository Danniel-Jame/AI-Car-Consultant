/**
 * VehiclePickerGrid — canonical visual vehicle/variant selector.
 *
 * Card-first grid (3 per row on desktop) shared by Compare selection and
 * the cost-estimator vehicle step. Compact filter chips/dropdowns only;
 * selection is staged by the parent and applied through one CTA.
 */
import { useTranslation } from 'react-i18next';
import { Dropdown } from '../ui/Dropdown';
import { catalogImageFor } from '../../lib/media';
import { Button } from '../ui/Button';
import { bodyTypeT } from '../../lib/catalogLabels';
import { formatPriceVnd, toUILang } from '../../lib/format';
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
  const { t, i18n } = useTranslation();
  const lang = toUILang(i18n.language);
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
    <div className="vpc" aria-label={labelledBy ?? t('compare.pickerTitle')}>
      <div className="vpc__filters">
        <label className="vpc__filter">
          <span>{t('compare.search')}</span>
          <input
            id="vpc-search"
            type="search"
            value={filters.query}
            maxLength={60}
            onChange={(e) => set({ query: e.target.value })}
            placeholder="VF 8…"
            aria-label={t('compare.search')}
          />
        </label>
        <div className="vpc__filter">
          <span>{t('compare.bodyType')}</span>
          <Dropdown
            label={t('compare.bodyType')}
            value={filters.body}
            onChange={(body) => set({ body })}
            options={[{ value: '', label: t('compare.all') }, ...bodyTypes.map((b) => ({ value: b, label: bodyTypeT(b, t) }))]}
          />
        </div>
        <div className="vpc__filter">
          <span>{t('compare.seats')}</span>
          <Dropdown
            label={t('compare.seats')}
            value={filters.seats}
            onChange={(seats) => set({ seats })}
            options={[{ value: '', label: t('compare.all') }, ...seatCounts.map((n) => ({ value: String(n), label: t('catalog.seatsExact', { v: Number(n) }) }))]}
          />
        </div>
        <div className="vpc__filter">
          <span>{t('compare.maxPrice')}</span>
          <Dropdown
            label={t('compare.maxPrice')}
            value={filters.maxPrice}
            onChange={(maxPrice) => set({ maxPrice })}
            options={[{ value: '', label: t('compare.all') }, ...[500_000_000, 900_000_000, 1_200_000_000]
              .filter((v) => maxPriceBound == null || v <= maxPriceBound)
              .map((v) => ({ value: String(v), label: `≤ ${formatPriceVnd(v, lang)}` }))]}
          />
        </div>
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
                {/* Same signature-paint studio image as the catalog and the header menu. */}
                <img className="vpc__photo" src={catalogImageFor(x.vehicleId, x.imageUrl) ?? ''} alt="" loading="lazy" decoding="async" />
                <span className="vpc__mark" aria-hidden="true">{staged ? '✓' : '+'}</span>
              </span>
              <strong>{x.vehicleName}</strong>
              <span className="vpc__variant">{x.name}</span>
              <span className="vpc__price">
                {typeof x.price_vnd === 'number'
                  ? formatPriceVnd(x.price_vnd, lang)
                  : t('compare.unknownPrice')}
              </span>
              <span className="vpc__meta">
                {[x.bodyType, x.seat_count != null ? t('catalog.seatsExact', { v: x.seat_count }) : null].filter(Boolean).join(' · ') ||
                  t('compare.unknownPrice')}
              </span>
            </button>
          );
        })}
      </div>
      {loading && <p className="vpc__loading">{t('compare.loading')}</p>}
      {filteredItems.length === 0 && !loading && <p>{t('catalog.empty')}</p>}
      {showCta && (
        <div className="vpc__cta">
          <Button variant="primary" size="lg" disabled={disabled} onClick={onConfirm}>
            {t('compare.compareCta')}
          </Button>
        </div>
      )}
    </div>
  );
}
