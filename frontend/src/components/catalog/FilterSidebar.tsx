/**
 * FilterSidebar — reference-style left rail: search, then inline groups.
 * Every control writes the same backend-backed CatalogFilters; nothing
 * here invents semantics (max-only price, single feature, min thresholds).
 */
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { formatPriceVnd } from '../../lib/format';
import type { CatalogFilters, FilterOptions } from '../../api/catalogApi';

interface Props {
  filters: CatalogFilters;
  bounds: FilterOptions | null;
  vehicles: Array<{ id: string; name: string }>;
  onChange: (next: CatalogFilters) => void;
  onClear: () => void;
}

const RANGE_PRESETS: Array<{ label: string; value?: number }> = [
  { label: 'Tất cả', value: undefined },
  { label: 'Từ 300 km', value: 300 },
  { label: 'Từ 450 km', value: 450 },
  { label: 'Từ 600 km', value: 600 },
];

const PRICE_PRESETS: Array<{ label: string; value?: number }> = [
  { label: 'Tất cả', value: undefined },
  { label: 'Dưới 500 triệu', value: 500_000_000 },
  { label: 'Dưới 900 triệu', value: 900_000_000 },
  { label: 'Dưới 1,2 tỷ', value: 1_200_000_000 },
];

export function FilterSidebar({ filters, bounds, vehicles, onChange, onClear }: Props) {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');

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

  const activeCount = [filters.max_price, filters.min_seats, filters.min_range_km, filters.feature].filter(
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
        <h2>Bộ lọc</h2>
        {activeCount > 0 && (
          <button type="button" className="fside__clear" onClick={onClear}>
            Xóa tất cả
          </button>
        )}
      </div>

      <form className="fside__search" onSubmit={submitSearch} role="search">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Tìm xe…"
          aria-label="Tìm mẫu xe theo tên"
          autoComplete="off"
        />
      </form>

      <section className="fside__group" aria-label="Số chỗ">
        <h3>Số chỗ</h3>
        <div className="fside__opts">
          {seats.map((s) =>
            optButton(
              `${s} chỗ`,
              filters.min_seats === s,
              () => onChange({ ...filters, min_seats: filters.min_seats === s ? undefined : s }),
              `Tối thiểu ${s} chỗ`,
            ),
          )}
        </div>
      </section>

      <section className="fside__group" aria-label="Tầm hoạt động">
        <h3>Tầm hoạt động</h3>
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

      <section className="fside__group" aria-label="Giá tối đa">
        <h3>Giá tối đa</h3>
        <input
          type="range"
          className="fside__range"
          min={minBound}
          max={maxBound}
          step={10_000_000}
          value={filters.max_price ?? maxBound}
          onChange={(e) => onChange({ ...filters, max_price: Number(e.target.value) })}
          aria-label="Giá tối đa (VND)"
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
              p.label === 'Tất cả' ? 'Mọi mức giá' : `Giá ${p.label.toLowerCase()}`,
            ),
          )}
        </div>
      </section>

      {features.length > 0 && (
        <section className="fside__group" aria-label="Tính năng">
          <h3>Tính năng</h3>
          {[...grouped.entries()].map(([cat, list]) => (
            <div key={cat} className="fside__cat">
              <h4>{cat}</h4>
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
        .fside { display: flex; flex-direction: column; gap: 26px; }
        .fside__head { display: flex; align-items: baseline; justify-content: space-between; }
        .fside__head h2 { margin: 0; font-size: 21px; font-weight: 800; letter-spacing: -0.01em; }
        .fside__clear { background: none; border: 0; color: var(--v-text); font-weight: 700; font-size: 13px; cursor: pointer; text-decoration: underline; text-underline-offset: 3px; min-height: 32px; }
        .fside__search input {
          width: 100%; padding: 13px 16px; border-radius: 10px;
          border: 1px solid var(--v-line); background: var(--v-surface);
          font-size: 15px; color: var(--v-text);
        }
        .fside__search input:focus { outline: none; border-color: var(--v-text); box-shadow: 0 0 0 3px rgba(10,10,10,0.08); }
        .fside__group { display: flex; flex-direction: column; gap: 10px; }
        .fside__group h3 { margin: 0; font-size: 15px; font-weight: 800; }
        .fside__cat h4 { margin: 6px 0 8px; font-size: 13px; font-weight: 700; color: var(--v-text-muted); }
        .fside__opts { display: flex; flex-wrap: wrap; gap: 8px; }
        .fside__opt {
          padding: 9px 15px; border-radius: 8px; border: 1px solid var(--v-line);
          background: var(--v-surface); font-size: 14px; font-weight: 600; color: var(--v-text);
          cursor: pointer; min-height: 40px;
          transition: background-color 180ms ease-out, color 180ms ease-out, border-color 180ms ease-out;
        }
        .fside__opt:hover { border-color: var(--v-text); }
        .fside__opt.is-active { background: var(--v-accent); border-color: var(--v-accent); color: #fff; }
        .fside__range { width: 100%; accent-color: var(--v-accent); }
        .fside__range-labels { display: flex; justify-content: space-between; font-size: 13px; color: var(--v-text-muted); font-variant-numeric: tabular-nums; }
      `}</style>
    </div>
  );
}
