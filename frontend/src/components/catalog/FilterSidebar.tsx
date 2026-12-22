/**
 * FilterSidebar — left rail: live search, then inline groups.
 * Seats are exact matches, features multi-select (AND: every selected
 * feature must be present — backend rule), price slider unsets at max bound.
 */
import { useTranslation } from 'react-i18next';
import { formatPriceVnd, toUILang } from '../../lib/format';
import { featureCategoryT } from '../../lib/catalogLabels';
import type { CatalogFilters, FilterOptions } from '../../api/catalogApi';

interface Props {
  filters: CatalogFilters;
  bounds: FilterOptions | null;
  search: string;
  onSearch: (value: string) => void;
  onChange: (next: CatalogFilters) => void;
  onClear: () => void;
}

const RANGE_VALUES: Array<number | undefined> = [undefined, 300, 450, 600];

const PRICE_VALUES: Array<number | undefined> = [undefined, 500_000_000, 900_000_000, 1_200_000_000];

export function FilterSidebar({ filters, bounds, search, onSearch, onChange, onClear }: Props) {
  const { t, i18n } = useTranslation();
  const lang = toUILang(i18n.language);
  const fallbackCat = t('catalog.features');

  const RANGE_PRESETS = RANGE_VALUES.map((value) => ({
    value,
    label:
      value === undefined
        ? t('catalog.all')
        : value === 300
          ? t('catalog.range300')
          : value === 450
            ? t('catalog.range450')
            : t('catalog.range600'),
  }));

  const PRICE_PRESETS = PRICE_VALUES.map((value) => ({
    value,
    label:
      value === undefined
        ? t('catalog.all')
        : value === 500_000_000
          ? t('catalog.priceUnder500')
          : value === 900_000_000
            ? t('catalog.priceUnder900')
            : t('catalog.priceUnder12'),
  }));

  const minBound = bounds?.min_price_vnd ?? 200_000_000;
  const maxBound = bounds?.max_price_vnd ?? 2_000_000_000;
  const seats = bounds?.seat_counts?.length ? bounds.seat_counts : [4, 5, 7];
  const features = bounds?.features ?? [];
  const grouped = new Map<string, typeof features>();
  for (const f of features) {
    const key = f.category || fallbackCat;
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key)!.push(f);
  }
  const selectedFeatures = filters.features ?? [];

  const activeCount = [
    filters.body_type,
    filters.sort && filters.sort !== 'name_asc' ? filters.sort : undefined,
    filters.max_price,
    filters.seat_count,
    filters.min_range_km,
    selectedFeatures.length > 0 ? selectedFeatures.join(',') : undefined,
    search.trim() !== '' ? search : undefined,
  ].filter((v) => v !== undefined).length;

  function toggleFeature(code: string) {
    const next = selectedFeatures.includes(code)
      ? selectedFeatures.filter((c) => c !== code)
      : [...selectedFeatures, code];
    onChange({ ...filters, features: next.length > 0 ? next : undefined });
  }

  function optButton(label: string, active: boolean, onClick: () => void, aria: string) {
    return (
      <button
        key={label}
        type="button"
        className={`fside__opt${active ? ' is-active' : ''}`}
        aria-pressed={active}
        aria-label={aria}
        onClick={onClick}
      >
        {label}
      </button>
    );
  }

  return (
    <div className="fside">
      <div className="fside__head">
        <h2>{t('catalog.filterTitle')}</h2>
        {activeCount > 0 && (
          <button type="button" className="fside__clear" onClick={onClear}>
            {t('catalog.clearAll')}
          </button>
        )}
      </div>

      <div className="fside__search" role="search">
        <input
          type="search"
          value={search}
          maxLength={60}
          onChange={(e) => onSearch(e.target.value)}
          placeholder={t('catalog.searchPh')}
          aria-label={t('catalog.searchLabel')}
          autoComplete="off"
        />
      </div>

      <section className="fside__group" aria-label={t('catalog.seats')}>
        <h3>{t('catalog.seats')}</h3>
        <div className="fside__opts">
          {seats.map((s) =>
            optButton(
              t('catalog.seatsValue', { v: s }),
              filters.seat_count === s,
              () => onChange({ ...filters, seat_count: filters.seat_count === s ? undefined : s }),
              t('catalog.seatsExact', { v: s }),
            ),
          )}
        </div>
      </section>

      <section className="fside__group" aria-label={t('catalog.range')}>
        <h3>{t('catalog.range')}</h3>
        <div className="fside__opts">
          {RANGE_PRESETS.map((p) =>
            optButton(
              p.label,
              (p.value ?? undefined) === filters.min_range_km,
              () => onChange({ ...filters, min_range_km: p.value }),
              p.label,
            ),
          )}
        </div>
      </section>

      <section className="fside__group" aria-label={t('catalog.maxPrice')}>
        <h3>{t('catalog.maxPrice')}</h3>
        <input
          type="range"
          className="fside__range"
          min={minBound}
          max={maxBound}
          step={10_000_000}
          value={filters.max_price ?? maxBound}
          onChange={(e) => {
            const value = Number(e.target.value);
            onChange({ ...filters, max_price: value >= maxBound ? undefined : value });
          }}
          aria-label={t('catalog.maxPriceAria')}
        />
        <div className="fside__range-labels" aria-hidden="true">
          <span>{formatPriceVnd(minBound, lang)}</span>
          <span>{formatPriceVnd(filters.max_price ?? maxBound, lang)}</span>
        </div>
        <div className="fside__opts">
          {PRICE_PRESETS.map((p) =>
            optButton(
              p.label,
              (p.value ?? undefined) === filters.max_price,
              () => onChange({ ...filters, max_price: p.value }),
              p.value === undefined ? t('catalog.anyPrice') : p.label,
            ),
          )}
        </div>
      </section>

      {features.length > 0 && (
        <section className="fside__group" aria-label={t('catalog.features')}>
          <h3>{t('catalog.features')}</h3>
          <p className="fside__rule">{t('catalog.featureRule')}</p>
          {[...grouped.entries()].map(([cat, list]) => (
            <div key={cat} className="fside__cat">
              <h4>{cat === fallbackCat ? fallbackCat : featureCategoryT(cat, t)}</h4>
              <div className="fside__opts" role="group" aria-label={cat === fallbackCat ? fallbackCat : featureCategoryT(cat, t)}>
                {list.map((f) =>
                  optButton(f.name, selectedFeatures.includes(f.code), () => toggleFeature(f.code), f.name),
                )}
              </div>
            </div>
          ))}
        </section>
      )}

      <style>{`
        .fside { display: flex; flex-direction: column; gap: 20px; }
        .fside__head { display: flex; align-items: baseline; justify-content: space-between; }
        .fside__head h2 { margin: 0; font-size: 18px; font-weight: 800; letter-spacing: -0.01em; }
        .fside__clear { background: none; border: 0; color: var(--v-text); font-weight: 700; font-size: 12.5px; cursor: pointer; text-decoration: underline; text-underline-offset: 3px; min-height: 32px; }
        .fside__search input {
          width: 100%; padding: 10px 14px; border-radius: 9px;
          border: 1px solid var(--v-line); background: var(--v-surface);
          font-size: 14px; color: var(--v-text);
        }
        .fside__search input:focus { outline: none; border-color: var(--v-text); box-shadow: 0 0 0 3px rgba(10,10,10,0.08); }
        .fside__group { display: flex; flex-direction: column; gap: 8px; }
        .fside__group h3 { margin: 0; font-size: 13.5px; font-weight: 800; }
        .fside__rule { margin: 0; font-size: 12px; color: var(--v-text-muted); }
        .fside__cat h4 { margin: 4px 0 6px; font-size: 12px; font-weight: 700; color: var(--v-text-muted); }
        .fside__opts { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); grid-auto-rows: 1fr; gap: 6px; }
        .fside__opt {
          padding: 8px 6px; border-radius: 8px; border: 1px solid var(--v-line);
          background: var(--v-surface); font-size: 13px; font-weight: 600; color: var(--v-text);
          cursor: pointer; min-height: 40px; width: 100%; overflow-wrap: anywhere;
          transition: background-color 180ms ease-out, color 180ms ease-out, border-color 180ms ease-out;
        }
        .fside__opt:hover { border-color: var(--v-text); }
        .fside__opt.is-active { background: var(--v-accent); border-color: var(--v-accent); color: #fff; }
        .fside__opt:focus-visible { outline: 2px solid var(--v-text); outline-offset: 2px; }
        .fside__range { width: 100%; accent-color: var(--v-accent); }
        .fside__range-labels { display: flex; justify-content: space-between; font-size: 12.5px; color: var(--v-text-muted); font-variant-numeric: tabular-nums; }
      `}</style>
    </div>
  );
}
