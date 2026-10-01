/**
 * FilterSidebar — reference-style left rail: search, then inline groups.
 * Every control writes the same backend-backed CatalogFilters; nothing
 * here invents semantics (max-only price, single feature, min thresholds).
 */
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { formatPriceVnd } from '../../lib/format';
import { featureCategoryVi } from '../../lib/catalogLabels';
import type { CatalogFilters, FilterOptions } from '../../api/catalogApi';

interface Props {
  filters: CatalogFilters;
  bounds: FilterOptions | null;
  vehicles: Array<{ id: string; name: string }>;
  onChange: (next: CatalogFilters) => void;
  onClear: () => void;
}

const RANGE_VALUES: Array<number | undefined> = [undefined, 300, 450, 600];

const PRICE_VALUES: Array<number | undefined> = [undefined, 500_000_000, 900_000_000, 1_200_000_000];

export function FilterSidebar({ filters, bounds, vehicles, onChange, onClear }: Props) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [search, setSearch] = useState('');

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
    const key = f.category || 'Tính năng';
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key)!.push(f);
  }

  const activeCount = [filters.body_type, filters.sort, filters.max_price, filters.min_seats, filters.min_range_km, filters.feature].filter(
    (v) => v !== undefined,
  ).length;

  function submitSearch(e: React.FormEvent) {
    e.preventDefault();
    const q = search.trim().toLowerCase().replace(/\s+/g, '');
    if (!q) return;
    const hit = vehicles.find(
      (v) =>
        v.id.toLowerCase().replace(/_/g, '') === q ||
        v.name.toLowerCase().replace(/\s+/g, '') === q ||
        v.name.toLowerCase().replace(/\s+/g, '').includes(q),
    );
    navigate(hit ? `/vehicles/${hit.id}` : '/catalog');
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

      <form className="fside__search" onSubmit={submitSearch} role="search">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t('catalog.searchPh')}
          aria-label={t('catalog.searchLabel')}
          autoComplete="off"
        />
      </form>

      <section className="fside__group" aria-label={t('catalog.seats')}>
        <h3>{t('catalog.seats')}</h3>
        <div className="fside__opts">
          {seats.map((s) =>
            optButton(
              t('catalog.seatsValue', { v: s }),
              filters.min_seats === s,
              () => onChange({ ...filters, min_seats: filters.min_seats === s ? undefined : s }),
              t('catalog.seatsMin', { v: s }),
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

      <label className="fside__group">
        <span>{t('catalog.sort')}</span>
        <select value={filters.sort ?? 'name_asc'}
          onChange={(e) => onChange({ ...filters, sort: e.target.value as CatalogFilters['sort'] })}>
          <option value="name_asc">{t('catalog.sortName')}</option>
          <option value="price_asc">{t('catalog.sortPriceAsc')}</option>
          <option value="price_desc">{t('catalog.sortPriceDesc')}</option>
          <option value="range_desc">{t('catalog.sortRange')}</option>
        </select>
      </label>

      <section className="fside__group" aria-label={t('catalog.maxPrice')}>
        <h3>{t('catalog.maxPrice')}</h3>
        <input
          type="range"
          className="fside__range"
          min={minBound}
          max={maxBound}
          step={10_000_000}
          value={filters.max_price ?? maxBound}
          onChange={(e) => onChange({ ...filters, max_price: Number(e.target.value) })}
          aria-label={t('catalog.maxPriceAria')}
        />
        <div className="fside__range-labels" aria-hidden="true">
          <span>{formatPriceVnd(minBound)}</span>
          <span>{formatPriceVnd(filters.max_price ?? maxBound)}</span>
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
          {[...grouped.entries()].map(([cat, list]) => (
            <div key={cat} className="fside__cat">
              <h4>{t(`featCat.${cat}`, { defaultValue: featureCategoryVi(cat) })}</h4>
              <div className="fside__opts">
                {list.map((f) =>
                  optButton(
                    f.name,
                    filters.feature === f.code,
                    () =>
                      onChange({ ...filters, feature: filters.feature === f.code ? undefined : f.code }),
                    f.name,
                  ),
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
        .fside__cat h4 { margin: 4px 0 6px; font-size: 12px; font-weight: 700; color: var(--v-text-muted); }
        .fside__opts { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); grid-auto-rows: 1fr; gap: 6px; }
        .fside__group select { width: 100%; min-height: 40px; padding: 8px 10px; border: 1px solid var(--v-line); border-radius: 8px; background: var(--v-surface); font-size: 13.5px; }
        .fside__opt {
          padding: 8px 6px; border-radius: 8px; border: 1px solid var(--v-line);
          background: var(--v-surface); font-size: 13px; font-weight: 600; color: var(--v-text);
          cursor: pointer; min-height: 40px; width: 100%; overflow-wrap: anywhere;
          transition: background-color 180ms ease-out, color 180ms ease-out, border-color 180ms ease-out;
        }
        .fside__opt:hover { border-color: var(--v-text); }
        .fside__opt.is-active { background: var(--v-accent); border-color: var(--v-accent); color: #fff; }
        .fside__range { width: 100%; accent-color: var(--v-accent); }
        .fside__range-labels { display: flex; justify-content: space-between; font-size: 12.5px; color: var(--v-text-muted); font-variant-numeric: tabular-nums; }
      `}</style>
    </div>
  );
}
