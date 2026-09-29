/**
 * Catalog filter toolbar — every control maps 1:1 to a backend
 * list_vehicles parameter (max_price, min_seats, min_range_km, feature,
 * sort). No frontend-only semantics: e.g. price is a "tối đa" slider
 * because the backend exposes max_price only.
 */
import { useEffect, useRef, useState } from 'react';
import { formatPriceVnd } from '../../lib/format';
import type { CatalogFilters, FilterOptions } from '../../api/catalogApi';

interface Props {
  filters: CatalogFilters;
  bounds: FilterOptions | null;
  onChange: (next: CatalogFilters) => void;
  onClear: () => void;
}

const RANGE_PRESETS: Array<{ label: string; value?: number }> = [
  { label: 'Tất cả' },
  { label: 'Từ 300 km', value: 300 },
  { label: 'Từ 450 km', value: 450 },
  { label: 'Từ 600 km', value: 600 },
];

// NOTE: backend documents price_asc/price_desc/range_desc sorts but all
// three 500 today (SELECT DISTINCT + ORDER BY aggregate defect, reported
// P1). Only name_asc works, so no sort control is exposed.

function Panel({ label, open, onToggle, children }: {
  label: string;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onToggle();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onToggle();
    };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, onToggle]);
  return (
    <div className="ffilter" ref={ref}>
      <button
        type="button"
        className={`ffilter__btn${open ? ' is-open' : ''}`}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={onToggle}
      >
        {label}
        <span aria-hidden="true" className="ffilter__caret">▾</span>
      </button>
      {open && (
        <div className="ffilter__panel" role="dialog" aria-label={label}>
          {children}
        </div>
      )}
    </div>
  );
}

export function FilterBar({ filters, bounds, onChange, onClear }: Props) {
  const [open, setOpen] = useState<string | null>(null);
  const toggle = (key: string) => setOpen(( cur) => (cur === key ? null : key));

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

  const chips: Array<{ key: string; label: string; clear: () => void }> = [];
  if (filters.max_price !== undefined) {
    chips.push({
      key: 'price',
      label: `≤ ${formatPriceVnd(filters.max_price)}`,
      clear: () => onChange({ ...filters, max_price: undefined }),
    });
  }
  if (filters.min_seats !== undefined) {
    chips.push({
      key: 'seats',
      label: `≥ ${filters.min_seats} chỗ`,
      clear: () => onChange({ ...filters, min_seats: undefined }),
    });
  }
  if (filters.min_range_km !== undefined) {
    chips.push({
      key: 'range',
      label: `≥ ${filters.min_range_km} km`,
      clear: () => onChange({ ...filters, min_range_km: undefined }),
    });
  }
  if (filters.feature) {
    chips.push({
      key: 'feature',
      label: features.find((f) => f.code === filters.feature)?.name ?? filters.feature,
      clear: () => onChange({ ...filters, feature: undefined }),
    });
  }

  return (
    <div className="ffilterbar">
      <div className="ffilterbar__row" role="toolbar" aria-label="Bộ lọc xe">
        <Panel label={`Giá${filters.max_price ? `: ≤ ${formatPriceVnd(filters.max_price)}` : ''}`} open={open === 'price'} onToggle={() => toggle('price')}>
          <div className="ffilter__group">
            <span className="ffilter__hint">Giá tối đa ({formatPriceVnd(minBound)} – {formatPriceVnd(maxBound)})</span>
            <input
              type="range"
              min={minBound}
              max={maxBound}
              step={10_000_000}
              value={filters.max_price ?? maxBound}
              onChange={(e) => onChange({ ...filters, max_price: Number(e.target.value) })}
              aria-label="Giá tối đa (VND)"
            />
            <label className="ffilter__number">
              <span>Tối đa (triệu)</span>
              <input
                type="number"
                min={Math.round(minBound / 1_000_000)}
                max={Math.round(maxBound / 1_000_000)}
                value={filters.max_price !== undefined ? Math.round(filters.max_price / 1_000_000) : ''}
                placeholder={String(Math.round(maxBound / 1_000_000))}
                onChange={(e) =>
                  onChange({
                    ...filters,
                    max_price: e.target.value ? Number(e.target.value) * 1_000_000 : undefined,
                  })
                }
              />
            </label>
          </div>
        </Panel>

        <Panel label={filters.min_seats ? `≥ ${filters.min_seats} chỗ` : 'Số chỗ'} open={open === 'seats'} onToggle={() => toggle('seats')}>
          <div className="ffilter__options" role="group" aria-label="Số chỗ tối thiểu">
            {seats.map((s) => (
              <button
                key={s}
                type="button"
                className={`ffilter__option${filters.min_seats === s ? ' is-active' : ''}`}
                aria-pressed={filters.min_seats === s}
                onClick={() => onChange({ ...filters, min_seats: filters.min_seats === s ? undefined : s })}
              >
                {s} chỗ
              </button>
            ))}
          </div>
        </Panel>

        <Panel label={filters.min_range_km ? `≥ ${filters.min_range_km} km` : 'Tầm hoạt động'} open={open === 'range'} onToggle={() => toggle('range')}>
          <div className="ffilter__options" role="group" aria-label="Tầm hoạt động tối thiểu">
            {RANGE_PRESETS.map((p) => {
              const active = (p.value ?? undefined) === filters.min_range_km;
              return (
                <button
                  key={p.label}
                  type="button"
                  className={`ffilter__option${active ? ' is-active' : ''}`}
                  aria-pressed={active}
                  onClick={() => onChange({ ...filters, min_range_km: p.value })}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
        </Panel>

        <Panel label={filters.feature ? (features.find((f) => f.code === filters.feature)?.name ?? 'Tính năng') : 'Tính năng'} open={open === 'feature'} onToggle={() => toggle('feature')}>
          <div className="ffilter__features">
            {[...grouped.entries()].map(([cat, list]) => (
              <fieldset key={cat} className="ffilter__fieldset">
                <legend>{cat}</legend>
                {list.map((f) => (
                  <button
                    key={f.code}
                    type="button"
                    className={`ffilter__option${filters.feature === f.code ? ' is-active' : ''}`}
                    aria-pressed={filters.feature === f.code}
                    onClick={() => onChange({ ...filters, feature: filters.feature === f.code ? undefined : f.code })}
                  >
                    {f.name}
                  </button>
                ))}
              </fieldset>
            ))}
            {features.length === 0 && <p className="ffilter__hint">Chưa có dữ liệu tính năng.</p>}
          </div>
        </Panel>

        {chips.length > 0 && (
          <button type="button" className="ffilterbar__clear" onClick={onClear}>
            Xóa bộ lọc
          </button>
        )}
      </div>

      {chips.length > 0 && (
        <ul className="ffilterbar__chips" aria-label="Bộ lọc đang dùng">
          {chips.map((c) => (
            <li key={c.key} className="ffilterbar__chip">
              {c.label}
              <button type="button" aria-label={`Bỏ bộ lọc ${c.label}`} onClick={c.clear}>×</button>
            </li>
          ))}
        </ul>
      )}

      <style>{`
        .ffilterbar { display: flex; flex-direction: column; gap: 12px; }
        .ffilterbar__row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
        .ffilter { position: relative; }
        .ffilter__btn {
          display: inline-flex; align-items: center; gap: 6px;
          padding: 10px 16px; border-radius: 999px;
          border: 1px solid var(--vf-line); background: var(--vf-surface);
          font-weight: 600; font-size: 14px; color: var(--vf-ink);
          transition: border-color var(--vf-dur-fast), box-shadow var(--vf-dur-fast);
          min-height: 44px;
        }
        .ffilter__btn:hover { border-color: var(--vf-blue-500); }
        .ffilter__btn.is-open { border-color: var(--vf-blue-600); box-shadow: var(--vf-shadow-2); }
        .ffilter__caret { font-size: 11px; color: var(--vf-muted); }
        .ffilter__panel {
          position: absolute; top: calc(100% + 8px); left: 0; z-index: var(--vf-z-overlay);
          min-width: 280px; max-width: min(360px, calc(100vw - 32px));
          background: var(--vf-surface); border: 1px solid var(--vf-line);
          border-radius: 14px; box-shadow: var(--vf-shadow-4); padding: 16px;
        }
        .ffilter__group { display: flex; flex-direction: column; gap: 12px; }
        .ffilter__hint { font-size: 13px; color: var(--vf-muted); }
        .ffilter__group input[type="range"] { width: 100%; accent-color: var(--vf-blue-600); }
        .ffilter__number { display: flex; flex-direction: column; gap: 4px; font-size: 13px; font-weight: 600; }
        .ffilter__number input {
          padding: 10px 12px; border: 1px solid var(--vf-line); border-radius: 8px;
          background: var(--vf-surface); color: var(--vf-ink);
        }
        .ffilter__options { display: flex; flex-wrap: wrap; gap: 8px; }
        .ffilter__option {
          padding: 9px 14px; border-radius: 999px; border: 1px solid var(--vf-line);
          background: var(--vf-surface); font-weight: 600; font-size: 14px; min-height: 40px;
        }
        .ffilter__option.is-active { background: var(--vf-navy-800); border-color: var(--vf-navy-800); color: #fff; }
        .ffilter__features { display: flex; flex-direction: column; gap: 12px; max-height: 320px; overflow-y: auto; }
        .ffilter__fieldset { border: 0; padding: 0; margin: 0; display: flex; flex-wrap: wrap; gap: 8px; }
        .ffilter__fieldset legend { font-size: 13px; font-weight: 700; color: var(--vf-muted); margin-bottom: 6px; padding: 0; }
        .ffilterbar__clear {
          background: none; border: 0; color: var(--vf-blue-600);
          font-weight: 700; cursor: pointer; min-height: 44px; padding: 0 8px;
        }
        .ffilterbar__chips { display: flex; flex-wrap: wrap; gap: 8px; }
        .ffilterbar__chip {
          display: inline-flex; align-items: center; gap: 8px;
          background: var(--vf-blue-50); color: var(--vf-blue-700);
          border-radius: 999px; padding: 6px 8px 6px 14px; font-size: 13px; font-weight: 600;
        }
        .ffilterbar__chip button {
          width: 24px; height: 24px; border-radius: 50%; border: 0;
          background: rgba(8, 68, 184, 0.12); color: inherit; cursor: pointer; font-size: 14px; line-height: 1;
        }
        @media (max-width: 640px) {
          .ffilter__panel { position: fixed; left: 16px; right: 16px; max-width: none; }
        }
      `}</style>
    </div>
  );
}
