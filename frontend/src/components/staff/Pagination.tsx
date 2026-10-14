/** Page controls for staff tables: «Trước 1 2 … 9 Sau», plus the shown range. */
import { useMemo, useState } from 'react';

export const PAGE_SIZE = 20;

/** Slice `rows` into pages; jumps back to page 1 whenever `resetKey` changes (new filters). */
export function usePaged<T>(rows: T[], resetKey: string, pageSize = PAGE_SIZE) {
  // The page belongs to one filter selection; a new selection starts at page 1.
  const [state, setState] = useState({ key: resetKey, page: 1 });
  const page = state.key === resetKey ? state.page : 1;
  const setPage = (next: number) => setState({ key: resetKey, page: next });
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const current = Math.min(page, pages);
  const items = useMemo(() => rows.slice((current - 1) * pageSize, current * pageSize), [rows, current, pageSize]);
  return { items, page: current, pages, total: rows.length, pageSize, setPage };
}

/** Page numbers with gaps: 1 … 4 5 6 … 12. */
function pageList(page: number, pages: number): Array<number | 'gap'> {
  const keep = new Set([1, pages, page - 1, page, page + 1].filter((n) => n >= 1 && n <= pages));
  const out: Array<number | 'gap'> = [];
  let last = 0;
  for (const n of [...keep].sort((a, b) => a - b)) {
    if (n - last > 1) out.push('gap');
    out.push(n);
    last = n;
  }
  return out;
}

export function Pagination({ page, pages, total, pageSize, setPage, unit = 'mục' }: {
  page: number;
  pages: number;
  total: number;
  pageSize: number;
  setPage: (page: number) => void;
  unit?: string;
}) {
  if (total === 0) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <nav className="st-pager" aria-label="Phân trang">
      <span className="st-pager__range tnum">{from}–{to} / {total} {unit}</span>
      {pages > 1 && (
        <div className="st-pager__pages">
          <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Trang trước">‹</button>
          {pageList(page, pages).map((n, i) => n === 'gap'
            ? <span key={`gap-${i}`} className="st-pager__gap">…</span>
            : (
              <button key={n} type="button" aria-current={n === page ? 'page' : undefined} onClick={() => setPage(n)}>
                {n}
              </button>
            ))}
          <button type="button" disabled={page >= pages} onClick={() => setPage(page + 1)} aria-label="Trang sau">›</button>
        </div>
      )}
    </nav>
  );
}
