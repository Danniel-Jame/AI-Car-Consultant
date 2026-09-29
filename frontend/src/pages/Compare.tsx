/**
 * Compare — 2–3 variants side-by-side, backend compare API only.
 * Unknown/unverified values render explicitly; never zero-filled.
 */
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useAsync, useLocalStorage } from 'react-use';
import { compareForSession, compareVariants } from '../api/compareApi';
import { getVariant } from '../api/catalogApi';
import { listVehicles } from '../api/catalogApi';
import { useAppStore } from '../store/useAppStore';
import { useAuthStore } from '../store/authStore';
import { apiErrorMessage } from '../lib/api';
import { PageHead } from '../components/layout/PageHead';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Pill } from '../components/ui/Pill';
import { EmptyState } from '../components/ui/EmptyState';
import { Spinner } from '../components/ui/Spinner';
import { VehicleImage } from '../components/vehicle/VehicleImage';
import { fadeUp, staggerParent } from '../lib/motion';
import type { VariantDetail } from '../types/api';

function cellValue(v: number | string | string[] | null | undefined, unit?: string | null): string {
  if (v === null || v === undefined) return 'Chưa công bố';
  if (Array.isArray(v)) return v.length > 0 ? v.join(', ') : '—';
  if (typeof v === 'number') return `${v.toLocaleString('vi-VN')}${unit ? ` ${unit}` : ''}`;
  return v === '' ? 'Chưa công bố' : unit ? `${v} ${unit}` : v;
}

export const Compare = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const toggleAiDrawer = useAppStore((s) => s.toggleAiDrawer);
  const updateUiContext = useAppStore((s) => s.updateUiContext);
  const user = useAuthStore((s) => s.user);
  const [persistedIds, setPersistedIds] = useLocalStorage<string[]>('p088_compare_ids', []);

  const ids = useMemo(
    () => (searchParams.get('ids')?.split(',').map((s) => s.trim()).filter(Boolean) ?? []).slice(0, 3),
    [searchParams],
  );
  const idsKey = ids.join(',');

  const catalog = useAsync(() => listVehicles({ page_size: 50 }), []);
  const backendSessionId = useAppStore((s) => s.sessionId);
  // Logged-in customers get profile-aware insights via their persisted
  // session; everyone else (and stale sessions) use the public compare.
  const result = useAsync(async () => {
    if (ids.length < 2) return null;
    if (user && backendSessionId) {
      try {
        return await compareForSession(backendSessionId, ids);
      } catch {
        // stale/foreign session id — fall through to public compare
      }
    }
    return compareVariants(ids);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idsKey, user?.id, backendSessionId]);
  const [details, setDetails] = useState<Record<string, VariantDetail>>({});

  useEffect(() => {
    updateUiContext({ page: 'compare', vehicleId: null, variantId: null });
  }, [updateUiContext]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (ids.length < 2) return;
      const entries = await Promise.all(
        ids.map(async (id) => {
          try {
            return [id, await getVariant(id)] as const;
          } catch {
            return null;
          }
        }),
      );
      if (!cancelled) {
        const map: Record<string, VariantDetail> = {};
        for (const e of entries) if (e) map[e[0]] = e[1];
        setDetails(map);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idsKey]);

  useEffect(() => {
    if (ids.length > 0) setPersistedIds(ids);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idsKey]);

  const [addId, setAddId] = useState('');
  const allVariants = useMemo(() => {
    const items = catalog.value?.items ?? [];
    return items.flatMap((v) => v.variants.map((x) => ({ ...x, vehicleName: v.name })));
  }, [catalog.value]);

  function setIds(next: string[]) {
    setSearchParams(next.length > 0 ? { ids: next.slice(0, 3).join(',') } : {});
  }

  if (ids.length < 2) {
    const suggestions = persistedIds && persistedIds.length >= 2 ? persistedIds : ['vf8_eco', 'vf6_plus'];
    return (
      <EmptyState
        icon="⚖️"
        title="So sánh xe VinFast"
        description="Chọn 2–3 phiên bản để so sánh side-by-side từ dữ liệu catalog chính thức"
        action={
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
            <Button variant="primary" onClick={() => setIds(suggestions.slice(0, 3))}>
              So sánh gợi ý ({suggestions.slice(0, 3).join(' · ')})
            </Button>
            <Link to="/catalog">
              <Button variant="secondary">Khám phá danh mục xe</Button>
            </Link>
          </div>
        }
      />
    );
  }

  if (result.loading || catalog.loading) {
    return (
      <div className="compare-loading">
        <Spinner size={40} label="Đang tải so sánh…" />
      </div>
    );
  }

  if (result.error || !result.value) {
    return (
      <EmptyState
        icon="⚠️"
        title="Không thể so sánh"
        description={result.error ? apiErrorMessage(result.error) : undefined}
        action={
          <div style={{ display: 'flex', gap: 8 }}>
            <Button variant="secondary" onClick={() => setIds([])}>
              Chọn lại
            </Button>
            <Link to="/catalog">
              <Button variant="primary">Danh mục xe</Button>
            </Link>
          </div>
        }
      />
    );
  }

  const cmp = result.value;

  return (
    <div className="compare">
      <nav className="compare__crumbs" aria-label="Breadcrumb">
        <Link to="/">Trang chủ</Link>
        <span>/</span>
        <Link to="/catalog">Danh mục xe</Link>
        <span>/</span>
        <span className="compare__crumbs-current">So sánh</span>
      </nav>

      <PageHead
        eyebrow={`So sánh ${cmp.variants.length} phiên bản`}
        title="So sánh chi tiết"
        subtitle={user ? undefined : 'Đăng nhập để so sánh theo hồ sơ nhu cầu của bạn'}
        actions={
          <Button variant="ai" onClick={() => toggleAiDrawer(true)} leadingIcon={<span>✦</span>}>
            Hỏi AI về sự khác biệt
          </Button>
        }
      />

      {/* Variant headers with real images */}
      <motion.div className="compare__vehicles" variants={staggerParent(0.08, 0.05)} initial="hidden" animate="show">
        {cmp.variants.map((v) => {
          const d = details[v.id];
          return (
            <motion.div key={v.id} variants={fadeUp}>
              <Card variant="elevated" padding="none" className="compare__card">
                <div className="compare__card-visual">
                  <VehicleImage vehicleId={d?.vehicle_id ?? v.id} name={v.name} />
                  <button
                    className="compare__card-remove"
                    aria-label={`Bỏ ${v.name} khỏi so sánh`}
                    onClick={() => setIds(ids.filter((x) => x !== v.id))}
                  >
                    ×
                  </button>
                </div>
                <div className="compare__card-body">
                  <h3>{v.name}</h3>
                  <div className="compare__price">
                    <span className="compare__price-label">Giá</span>
                    <span className="compare__price-value">{v.price_vnd.toLocaleString('vi-VN')} ₫</span>
                  </div>
                </div>
              </Card>
            </motion.div>
          );
        })}
        {ids.length < 3 && (
          <Card variant="outlined" padding="lg" className="compare__add-card">
            <label className="compare__variant">
              <span>Thêm phiên bản:</span>
              <select value={addId} onChange={(e) => setAddId(e.target.value)} aria-label="Thêm phiên bản">
                <option value="">— Chọn —</option>
                {allVariants
                  .filter((x) => !ids.includes(x.id))
                  .map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.vehicleName} {x.name}
                    </option>
                  ))}
              </select>
            </label>
            <Button variant="secondary" disabled={!addId} onClick={() => addId && setIds([...ids, addId])}>
              Thêm vào so sánh
            </Button>
          </Card>
        )}
      </motion.div>

      {/* Backend criteria table */}
      <Card variant="elevated" padding="none" className="compare__spec-card">
        <table className="compare__spec-table">
          <tbody>
            {cmp.criteria.map((c) => (
              <tr key={c.code}>
                <th>
                  {c.label}
                  {c.unit ? ` (${c.unit})` : ''}
                </th>
                {cmp.variants.map((v) => (
                  <td key={v.id} className={c.differs ? 'is-better' : ''}>
                    {cellValue(c.values[v.id], null)}
                    {c.differs && <Pill variant="green" size="sm">Khác biệt</Pill>}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      {/* Personalized insights from backend */}
      {cmp.insights.length > 0 && (
        <Card variant="gradient" padding="lg" className="compare__insight">
          <div className="compare__insight-icon">✦</div>
          <div className="compare__insight-body">
            <h4>Nhận xét theo nhu cầu của bạn</h4>
            {cmp.insights.map((insight, i) => (
              <p key={i}>{insight}</p>
            ))}
          </div>
          <Button variant="primary" onClick={() => toggleAiDrawer(true)}>
            Tư vấn ngay
          </Button>
        </Card>
      )}

      <div className="compare__nav">
        <Link to="/catalog">
          <Button variant="secondary">← Quay lại danh mục</Button>
        </Link>
        <Link to="/profile">
          <Button variant="ai">Xác nhận nhu cầu của bạn</Button>
        </Link>
      </div>

      <style>{`
        .compare { display: flex; flex-direction: column; gap: var(--vf-space-6); }
        .compare-loading { display: flex; justify-content: center; padding: 80px 0; }
        .compare__crumbs { display: flex; gap: 8px; align-items: center; font-size: var(--vf-text-sm); color: var(--vf-muted); }
        .compare__crumbs a { color: var(--vf-blue-600); font-weight: var(--vf-weight-semibold); }
        .compare__crumbs-current { color: var(--vf-ink); font-weight: var(--vf-weight-semibold); }
        .compare__vehicles { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: var(--vf-space-4); }
        .compare__card { overflow: hidden; }
        .compare__card-visual { position: relative; aspect-ratio: 16 / 9; background: linear-gradient(160deg, #f4f7fb 0%, #e6ecf4 100%); }
        .compare__card-visual .vehicle-image { position: absolute; inset: 4%; width: 92%; height: 92%; object-fit: contain; }
        .compare__card-remove { position: absolute; top: 12px; right: 12px; width: 28px; height: 28px; border-radius: 50%; background: var(--vf-surface); border: 1px solid var(--vf-line); cursor: pointer; z-index: 2; }
        .compare__card-body { padding: var(--vf-space-5); display: flex; flex-direction: column; gap: var(--vf-space-2); }
        .compare__card-body h3 { margin: 0; }
        .compare__price-value { font-size: var(--vf-text-xl); font-weight: 800; }
        .compare__add-card { display: flex; flex-direction: column; gap: 12px; justify-content: center; }
        .compare__variant { display: flex; flex-direction: column; gap: 6px; font-weight: 600; }
        .compare__variant select { padding: 10px 12px; border: 1px solid var(--vf-line); border-radius: 8px; background: var(--vf-surface); }
        .compare__spec-card { overflow-x: auto; }
        .compare__spec-table { width: 100%; border-collapse: collapse; min-width: 600px; }
        .compare__spec-table tr { border-bottom: 1px solid var(--vf-line-soft); }
        .compare__spec-table th { text-align: left; padding: 14px 18px; color: var(--vf-muted); width: 220px; }
        .compare__spec-table td { padding: 14px 18px; font-weight: 600; }
        .compare__spec-table td.is-better { background: linear-gradient(180deg, var(--vf-green-50) 0%, transparent 100%); }
        .compare__insight { display: flex; align-items: center; gap: 16px; }
        .compare__insight-icon { width: 48px; height: 48px; border-radius: 12px; background: linear-gradient(135deg, var(--vf-blue-500), var(--vf-blue-700)); color: #fff; display: flex; align-items: center; justify-content: center; font-size: 24px; flex-shrink: 0; }
        .compare__insight-body { flex: 1; }
        .compare__insight-body h4 { margin: 0 0 6px; }
        .compare__insight-body p { margin: 2px 0; font-size: 14px; }
        .compare__nav { display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
        @media (max-width: 640px) { .compare__insight { flex-direction: column; text-align: center; } }
      `}</style>
    </div>
  );
};
