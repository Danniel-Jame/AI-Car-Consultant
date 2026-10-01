/**
 * Large segmented quick-filter tabs spanning the inventory width.
 * Each tab is an EXACT backend filter state — no invented semantics.
 */
import { useTranslation } from 'react-i18next';
import type { CatalogFilters } from '../../api/catalogApi';
import { bodyTypeVi } from '../../lib/catalogLabels';
import './QuickTabs.css';

interface Props {
  filters: CatalogFilters;
  bodyTypes: string[];
  onChange: (next: CatalogFilters) => void;
}

export function QuickTabs({ filters, bodyTypes, onChange }: Props) {
  const { t } = useTranslation();
  return (
    <div className="qtabs" role="group" aria-label={t('catalog.bodyType')}>
      {['', ...bodyTypes].map((type) => {
        const active = (filters.body_type ?? '') === type;
        return (
          <button
            key={type}
            type="button"
            aria-pressed={active}
            className={`qtabs__tab${active ? ' is-active' : ''}`}
            onClick={() => onChange({ ...filters, body_type: type || undefined })}
          >
            {type === '' ? t('catalog.all') : t(`bodyType.${type}`, { defaultValue: bodyTypeVi(type) })}
          </button>
        );
      })}
    </div>
  );
}
