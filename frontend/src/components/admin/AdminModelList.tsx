/**
 * Model picker shared by the catalog and media admin pages: a search box and
 * a compact list with each model's catalog picture, segment, trim count and
 * whether it is on sale. The list scrolls on its own so the page stays short.
 */
import { useMemo, useState } from 'react';
import { catalogImageFor } from '../../lib/media';
import './AdminWorkbench.css';

export interface ModelListItem {
  id: string;
  name: string;
  body_type?: string | null;
  variant_count: number;
  active: boolean;
  primary_image_url?: string | null;
}

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export function AdminModelList({ items, selectedId, onSelect, title = 'Dòng xe' }: {
  items: ModelListItem[];
  selectedId?: string | null;
  onSelect: (item: ModelListItem) => void;
  title?: string;
}) {
  const [query, setQuery] = useState('');
  const visible = useMemo(() => {
    const q = norm(query.trim());
    return items.filter((v) => !q || norm(`${v.name} ${v.body_type ?? ''}`).includes(q));
  }, [items, query]);

  return (
    <aside className="awb-models" aria-label={title}>
      <div className="awb-models__head">
        <h2>{title} <span className="tnum">{items.length}</span></h2>
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Tìm dòng xe" aria-label="Tìm dòng xe" />
      </div>
      <ul className="awb-models__list">
        {visible.map((v) => {
          const image = catalogImageFor(v.id, v.primary_image_url);
          return (
            <li key={v.id}>
              <button type="button" className={`awb-model${selectedId === v.id ? ' is-active' : ''}`} aria-pressed={selectedId === v.id} onClick={() => onSelect(v)}>
                <span className="awb-model__thumb">{image ? <img src={image} alt="" loading="lazy" /> : null}</span>
                <span className="awb-model__text">
                  <strong>{v.name}</strong>
                  <small>{v.active ? '' : 'Ngừng bán · '}{v.body_type || 'Chưa phân khúc'} · {v.variant_count} phiên bản</small>
                </span>
              </button>
            </li>
          );
        })}
        {visible.length === 0 && <li className="awb-models__empty">Không có dòng xe phù hợp.</li>}
      </ul>
    </aside>
  );
}
