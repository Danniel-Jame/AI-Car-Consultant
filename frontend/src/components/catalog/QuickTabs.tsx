/**
 * Large segmented quick-filter tabs spanning the inventory width.
 * Each tab is an EXACT backend filter state — no invented semantics.
 */
import type { CatalogFilters } from '../../api/catalogApi';
import './QuickTabs.css';

interface Props {
  filters: CatalogFilters;
  onChange: (next: CatalogFilters) => void;
}

interface Tab {
  id: string;
  label: string;
  state: CatalogFilters;
}

const TABS: Tab[] = [
  { id: 'all', label: 'Tất cả', state: {} },
  { id: 'seats5', label: '5 chỗ', state: { min_seats: 5 } },
  { id: 'seats7', label: '7 chỗ', state: { min_seats: 7 } },
  { id: 'budget', label: '≤ 500 triệu', state: { max_price: 500_000_000 } },
  { id: 'range', label: 'Tầm xa', state: { min_range_km: 500 } },
];

function sameState(a: CatalogFilters, b: CatalogFilters): boolean {
  const keys: Array<keyof CatalogFilters> = ['max_price', 'min_seats', 'min_range_km', 'feature', 'sort'];
  return keys.every((k) => (a[k] ?? undefined) === (b[k] ?? undefined));
}

export function QuickTabs({ filters, onChange }: Props) {
  return (
    <div className="qtabs" role="tablist" aria-label="Lọc nhanh">
      {TABS.map((t) => {
        const active = sameState(filters, t.state);
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={active}
            className={`qtabs__tab${active ? ' is-active' : ''}`}
            onClick={() => onChange(active ? {} : { ...t.state })}
          >
            {t.label}
          </button>
        );
      })}
    </div>
  );
}
