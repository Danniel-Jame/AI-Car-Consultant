/**
 * TcoPage — public TCO calculator landing page (Mục 6).
 *
 * Lets end-users pick a variant and estimate ownership cost without
 * having to log in. This is the user-facing TCO tool.
 */
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { listVehicles } from '../api/catalogApi';
import { useAppStore } from '../store/useAppStore';
import { apiErrorMessage } from '../lib/api';
import { PageHead } from '../components/layout/PageHead';
import { Card } from '../components/ui/Card';
import { TcoCalculator } from '../components/features/TcoCalculator';
import { Spinner } from '../components/ui/Spinner';

interface VariantOption {
  id: string;
  name: string;
  vehicle_name: string;
  price_vnd: number;
}

export const TcoPage = () => {
  const [variants, setVariants] = useState<VariantOption[]>([]);
  const [selected, setSelected] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchParams] = useSearchParams();
  const updateUiContext = useAppStore((s) => s.updateUiContext);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const data = await listVehicles({ page_size: 50 });
        if (!mounted) return;
        const flat: VariantOption[] = [];
        for (const veh of data.items || []) {
          for (const v of veh.variants || []) {
            flat.push({
              id: v.id,
              name: v.name,
              vehicle_name: veh.name,
              price_vnd: v.price_vnd,
            });
          }
        }
        setVariants(flat);
        const preselect = searchParams.get('variant');
        setSelected(preselect && flat.some((v) => v.id === preselect) ? preselect : flat[0]?.id ?? '');
      } catch (e) {
        if (mounted) setError(apiErrorMessage(e));
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [searchParams]);

  useEffect(() => {
    updateUiContext({ page: 'tco', vehicleId: null, variantId: selected || null });
  }, [selected, updateUiContext]);

  const current = variants.find((v) => v.id === selected);

  return (
    <div className="tco-page">
      <PageHead
        title="TCO — Ước tính chi phí sở hữu"
        subtitle="Tính toán chi phí vận hành thực tế cho từng dòng xe VinFast"
      />

      <div className="tco-page__layout">
        <Card className="tco-page__picker">
          <h3>Chọn dòng xe</h3>
          {loading ? (
            <Spinner size={32} />
          ) : error ? (
            <p className="tco-page__error">⚠️ {error}</p>
          ) : (
            <select
              value={selected}
              onChange={(e) => setSelected(e.target.value)}
              aria-label="Chọn variant"
            >
              {variants.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.vehicle_name} — {v.name}
                </option>
              ))}
            </select>
          )}
        </Card>

        {current && (
          <motion.div
            key={current.id}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="tco-page__widget"
          >
            <TcoCalculator variantId={current.id} defaultPriceVnd={current.price_vnd} />
            <p className="tco-page__hint">
              Giá bán lại ước tính mặc định = 40% giá mua. Bạn có thể điều chỉnh theo thị trường thực tế.
            </p>
          </motion.div>
        )}
      </div>

      <style>{`
        .tco-page { max-width: 1100px; margin: 0 auto; padding: 24px 16px 64px; }
        .tco-page__layout {
          display: grid;
          grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);
          gap: 20px;
          margin-top: 20px;
        }
        @media (max-width: 720px) {
          .tco-page__layout { grid-template-columns: 1fr; }
        }
        .tco-page__picker select {
          width: 100%;
          padding: 8px;
          border-radius: 6px;
          border: 1px solid var(--vf-line, #d1d5db);
          font-size: 14px;
          margin-top: 8px;
        }
        .tco-page__error { color: #b91c1c; font-size: 13px; }
        .tco-page__hint { font-size: 12px; color: var(--vf-muted, #6b7280); margin-top: 8px; }
      `}</style>
    </div>
  );
};
