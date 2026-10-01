/**
 * TcoPage — public TCO calculator landing page (Mục 6).
 *
 * Lets end-users pick a variant and estimate ownership cost without
 * having to log in. This is the user-facing TCO tool.
 */
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { listVehicles } from '../api/catalogApi';
import { useAppStore } from '../store/useAppStore';
import { apiErrorMessage } from '../lib/api';
import { PageHead } from '../components/layout/PageHead';
import { Card } from '../components/ui/Card';
import { WizardSteps } from '../components/ui/WizardSteps';
import { TcoCalculator } from '../components/features/TcoCalculator';
import { Spinner } from '../components/ui/Spinner';

interface VariantOption {
  id: string;
  name: string;
  vehicle_name: string;
  price_vnd: number;
}

export const TcoPage = () => {
  const { t } = useTranslation();
  const [variants, setVariants] = useState<VariantOption[]>([]);
  const [selected, setSelected] = useState<string>('');
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [hasResult, setHasResult] = useState(false);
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
        // Preserve Compare → TCO transfer: ?variants=a,b (preferred),
        // ?ids=a,b (compare link), or legacy ?variant=a.
        const multi =
          searchParams.get('variants') ?? searchParams.get('ids') ?? searchParams.get('variant');
        const wanted = (multi ?? '').split(',').map((s) => s.trim()).filter(Boolean);
        const firstValid = wanted.find((id) => flat.some((v) => v.id === id));
        setSelected(firstValid ?? flat[0]?.id ?? '');
        if (wanted.length > 1) setCompareIds(wanted.filter((id) => flat.some((v) => v.id === id)).slice(0, 3));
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
  const steps = [t('tco.stepCar'), t('tco.stepInputs'), t('tco.stepResult')];
  const activeStep = !current ? 1 : hasResult ? 3 : 2;

  function pick(id: string) {
    setSelected(id);
    setHasResult(false);
  }

  const compareOptions = compareIds.filter((id) => variants.some((v) => v.id === id));

  return (
    <div className="tco-page">
      <PageHead
        title={t('tco.title')}
        subtitle={t('tco.sub')}
      />
      <WizardSteps active={activeStep} labels={steps} />

      <div className="tco-page__layout">
        <Card className="tco-page__picker">
          <h3>{t('tco.pick')}</h3>
          {loading ? (
            <Spinner size={32} />
          ) : error ? (
            <p className="tco-page__error">⚠️ {error}</p>
          ) : (
            <>
              <select
                value={selected}
                onChange={(e) => pick(e.target.value)}
                aria-label={t('tco.pickVariant')}
              >
                {variants.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.vehicle_name} — {v.name}
                  </option>
                ))}
              </select>
              {compareOptions.length > 1 && (
                <div className="tco-page__chips" role="group" aria-label={t('nav.tco')}>
                  {compareOptions.map((id) => {
                    const v = variants.find((x) => x.id === id);
                    return (
                      <button
                        key={id}
                        type="button"
                        className={`v-pillbtn${id === selected ? ' is-active' : ''}`}
                        aria-pressed={id === selected}
                        onClick={() => pick(id)}
                      >
                        {v ? `${v.vehicle_name} ${v.name}` : id}
                      </button>
                    );
                  })}
                </div>
              )}
              <p className="tco-page__hint">{t('tco.compareHint', { defaultValue: 'Từ trang So sánh, các xe đã chọn sẽ xuất hiện ở đây để bạn chuyển đổi nhanh.' })}</p>
            </>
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
            <TcoCalculator variantId={current.id} defaultPriceVnd={current.price_vnd} onDone={() => setHasResult(true)} />
            <p className="tco-page__hint">
              {t('tco.resaleHint')}
            </p>
          </motion.div>
        )}
      </div>

      <style>{`
        .tco-page { max-width: 1100px; margin: 0 auto; padding: 24px 16px 64px; }
        .tco-page .wizard { margin-top: 20px; }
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
        .tco-page__chips { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
        .tco-page__error { color: #b91c1c; font-size: 13px; }
        .tco-page__hint { font-size: 12px; color: var(--vf-muted, #6b7280); margin-top: 8px; }
      `}</style>
    </div>
  );
};
