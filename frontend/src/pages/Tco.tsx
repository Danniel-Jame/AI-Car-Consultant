/**
 * TcoPage — single continuous ownership-cost calculator (no stepper).
 *
 * LEFT: vehicle selection. RIGHT: statutory rolling estimate or usage TCO.
 */
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { listVehicles } from '../api/catalogApi';
import { useAppStore } from '../store/useAppStore';
import { apiErrorMessage } from '../lib/api';
import { formatPriceVnd } from '../lib/format';
import { PageHead } from '../components/layout/PageHead';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Modal } from '../components/ui/Modal';
import { TcoCalculator } from '../components/features/TcoCalculator';
import { RollingCostCalculator } from '../components/features/RollingCostCalculator';
import { VehiclePickerGrid, type PickerFilters, type PickerItem } from '../components/vehicle/VehiclePickerGrid';
import { Spinner } from '../components/ui/Spinner';
import { catalogImageFor } from '../lib/media';

interface VariantOption {
  id: string;
  name: string;
  vehicle_id: string;
  vehicle_name: string;
  price_vnd: number;
  seat_count: number;
}

export const TcoPage = () => {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const paramYears = searchParams.get('years') ? Number(searchParams.get('years')) : undefined;
  const paramMonthlyKm = searchParams.get('monthly_km') ? Number(searchParams.get('monthly_km')) : undefined;
  const [variants, setVariants] = useState<VariantOption[]>([]);
  const [selected, setSelected] = useState<string>('');
  const initialView =
    searchParams.get('tab') === 'ownership' ||
    searchParams.get('view') === 'ownership' ||
    searchParams.get('tab') === 'tco' ||
    searchParams.get('view') === 'tco'
      ? 'ownership'
      : 'rolling';
  const [view, setView] = useState<'rolling' | 'ownership'>(initialView);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [vehicleItems, setVehicleItems] = useState<PickerItem[]>([]);
  const [gridFilters, setGridFilters] = useState<PickerFilters>({ query: '', body: '', seats: '', maxPrice: '' });
  const [bodyTypes, setBodyTypes] = useState<string[]>([]);
  const [seatCounts, setSeatCounts] = useState<Array<number | string>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [draft, setDraft] = useState<string>('');
  const updateUiContext = useAppStore((s) => s.updateUiContext);

  useEffect(() => {
    const tabParam = searchParams.get('tab') ?? searchParams.get('view');
    if (tabParam === 'ownership' || tabParam === 'tco') {
      setView('ownership');
    } else if (tabParam === 'rolling') {
      setView('rolling');
    }
  }, [searchParams]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const data = await listVehicles({ page_size: 100, include_inactive: true });
        if (!mounted) return;
        const flat: VariantOption[] = [];
        for (const veh of data.items || []) {
          for (const v of veh.variants || []) {
            flat.push({
              id: v.id,
              name: v.name,
              vehicle_id: veh.id,
              vehicle_name: veh.name,
              price_vnd: v.price_vnd,
              seat_count: v.seat_count,
            });
          }
        }
        const passengerVariants = flat.filter((variant) => variant.vehicle_id !== 'vinbus');
        setVariants(passengerVariants);
        setVehicleItems(
          passengerVariants.map((v) => {
            const veh = (data.items || []).find((item) => item.id === v.vehicle_id);
            return {
              id: v.id,
              vehicleId: v.vehicle_id,
              vehicleName: v.vehicle_name,
              name: v.name,
              price_vnd: v.price_vnd,
              bodyType: veh?.body_type ?? null,
              seat_count: v.seat_count,
              imageUrl: veh?.primary_image_url ?? null,
            };
          }),
        );
        setBodyTypes(Array.from(new Set((data.items || []).filter((veh) => veh.id !== 'vinbus').map((veh) => veh.body_type).filter(Boolean))) as string[]);
        setSeatCounts(Array.from(new Set(passengerVariants.map((v) => v.seat_count))).sort((a, b) => a - b));
        // Preserve Compare/Detail → TCO transfer: ?variants=a,b (preferred),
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
    updateUiContext({ page: 'tco', vehicleId: null, variantId: selected || null, variantIds: [], search: '' });
  }, [selected, updateUiContext]);

  const current = variants.find((v) => v.id === selected);
  const compareOptions = compareIds.filter((id) => variants.some((v) => v.id === id));

  return (
    <div className="tco-page">
      <PageHead
        title={t('tco.title')}
        subtitle={t('tco.sub')}
      />

      <div className="tco-page__layout">
        <Card className="tco-page__config">
          <h3>{t('tco.pick')}</h3>
          {loading ? (
            <Spinner size={32} />
          ) : error ? (
            <p className="tco-page__error">⚠️ {error}</p>
          ) : (
            <>
              {current && (
                <button type="button" className="tco-page__current" onClick={() => { setDraft(selected); setGridFilters({ query: '', body: '', seats: '', maxPrice: '' }); setPickerOpen(true); }} aria-label={`Đổi xe đang chọn: ${current.vehicle_name} ${current.name}`}>
                  <img className="tco-page__photo" src={catalogImageFor(current.vehicle_id, vehicleItems.find((item) => item.id === current.id)?.imageUrl) ?? ''} alt={current.vehicle_name} decoding="async" />
                  <span className="tco-page__current-copy"><strong>{current.vehicle_name}</strong><span>{current.name} · {formatPriceVnd(current.price_vnd)}</span></span>
                  <span className="tco-page__change">{t('compare.openPicker', { defaultValue: 'Chọn xe' })} →</span>
                </button>
              )}
              {!current && (
                <Button variant="primary" onClick={() => { setDraft(''); setPickerOpen(true); }}>
                  {t('compare.openPicker', { defaultValue: 'Chọn xe' })}
                </Button>
              )}
              <Modal
                isOpen={pickerOpen}
                onClose={() => setPickerOpen(false)}
                title={t('tco.pick')}
                subtitle={undefined}
                size="xl"
                footer={
                  <Button variant="primary" size="lg" disabled={!draft} onClick={() => { if (draft) setSelected(draft); setPickerOpen(false); }}>
                    {t('tco.pickVariant', { defaultValue: 'Chọn xe này' })}
                  </Button>
                }
              >
                <VehiclePickerGrid
                  items={vehicleItems}
                  selected={draft ? [draft] : []}
                  max={1}
                  single
                  loading={false}
                  filters={gridFilters}
                  onFiltersChange={setGridFilters}
                  bodyTypes={bodyTypes}
                  seatCounts={seatCounts}
                  maxPriceBound={null}
                  showCta={false}
                  onToggle={(id) => setDraft((cur) => (cur === id ? cur : id))}
                  labelledBy={t('tco.pick')}
                />
              </Modal>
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
                        onClick={() => setSelected(id)}
                      >
                        {v ? `${v.vehicle_name} ${v.name}` : id}
                      </button>
                    );
                  })}
                </div>
              )}
              {current && (
                <div className="tco-page__initial">
                  <h4>{t('tco.initialCost', { defaultValue: 'Chi phí ban đầu' })}</h4>
                  <dl>
                    <div>
                      <dt>{t('tco.carPrice')}</dt>
                      <dd className="tnum">{formatPriceVnd(current.price_vnd)}</dd>
                    </div>
                  </dl>

                </div>
              )}
            </>
          )}
        </Card>

        {current && (
          <div className="tco-page__widget">
            <div className="tco-page__tabs" role="group" aria-label="Loại chi phí">
              <button type="button" aria-pressed={view === 'rolling'} className={view === 'rolling' ? 'is-active' : ''} onClick={() => setView('rolling')}>Lăn bánh</button>
              <button type="button" aria-pressed={view === 'ownership'} className={view === 'ownership' ? 'is-active' : ''} onClick={() => setView('ownership')}>Sử dụng dài hạn</button>
            </div>
            {view === 'rolling' ? (
              <RollingCostCalculator priceVnd={current.price_vnd} seats={current.seat_count} />
            ) : (
              <motion.div
                key={current.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3 }}
              >
                <TcoCalculator
                  variantId={current.id}
                  priceVnd={current.price_vnd}
                  vehicleName={`${current.vehicle_name} ${current.name}`}
                  seats={current.seat_count}
                  initialYears={paramYears}
                  initialMonthlyKm={paramMonthlyKm}
                />
              </motion.div>
            )}
          </div>
        )}
      </div>

      <style>{`
        .tco-page { max-width: 1200px; margin: 0 auto; padding: 24px 16px 64px; }
        .tco-page__layout {
          display: grid;
          grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
          gap: 20px;
          margin-top: 20px;
          align-items: start;
        }
        @media (max-width: 900px) {
          .tco-page__layout { grid-template-columns: 1fr; }
        }
        .tco-page__config { display: flex; flex-direction: column; gap: 14px; }
        .tco-page__config h3 { margin: 0; }
        .tco-page__current { width: 100%; min-height: 300px; display: grid; grid-template-rows: minmax(170px, 1fr) auto; align-items: stretch; text-align: left; gap: 14px; border: 1px solid var(--vf-line, #e5e7eb); border-radius: 18px; padding: 16px; background: #fff; color: var(--v-text, #0a0a0a); cursor: pointer; box-shadow: 0 5px 20px rgba(15, 23, 42, .07); transition: border-color 180ms ease-out, box-shadow 180ms ease-out, transform 180ms ease-out; }
        .tco-page__current > .tco-page__photo { width: 100%; height: 100%; min-height: 170px; object-fit: contain; border-radius: 12px; background: var(--v-surface-muted, #f4f4f5); }
        .tco-page__current-copy { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
        .tco-page__current-copy strong, .tco-page__current-copy > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .tco-page__current strong { font-size: 18px; }
        .tco-page__current-copy > span, .tco-page__change { font-size: 13px; color: var(--vf-muted, #6b7280); }
        .tco-page__change { align-self: start; margin-top: 8px; font-weight: 750; color: var(--v-accent, #1769d2); }
        .tco-page__current:hover { border-color: var(--v-accent, #1769d2); box-shadow: 0 10px 28px rgba(15, 23, 42, .11); transform: translateY(-2px); }
        .tco-page__current:focus-visible { outline: 3px solid var(--v-accent, #1769d2); outline-offset: 3px; }
        @media (max-width: 520px) { .tco-page__current { min-height: 250px; grid-template-rows: 150px auto; } .tco-page__current > .tco-page__photo { min-height: 150px; } }
        .tco-page__field { display: flex; flex-direction: column; gap: 6px; font-size: 13px; font-weight: 600; }
        .tco-page__field select {
          width: 100%;
          padding: 12px 14px;
          border-radius: 10px;
          border: 1px solid var(--vf-line, #d1d5db);
          font-size: 14px;
          background: var(--vf-surface, #fff);
          color: var(--v-text, #101926);
        }
        .tco-page__chips { display: flex; flex-wrap: wrap; gap: 8px; }
        .tco-page__tabs { display: flex; gap: 8px; margin-bottom: 14px; }
        .tco-page__tabs button { border: 1px solid var(--vf-line, #d1d5db); border-radius: 999px; padding: 10px 18px; background: #fff; font-weight: 700; cursor: pointer; }
        .tco-page__tabs button.is-active { background: #101926; color: #fff; border-color: #101926; }
        .tco-page__initial { border-top: 1px solid var(--vf-line-soft, #eef0f3); padding-top: 14px; }
        .tco-page__initial h4 { margin: 0 0 8px; font-size: 14px; }
        .tco-page__initial dl { margin: 0; }
        .tco-page__initial dl > div { display: flex; justify-content: space-between; gap: 12px; padding: 6px 0; }
        .tco-page__initial dt { color: var(--vf-muted, #6b7280); font-size: 13px; }
        .tco-page__initial dd { margin: 0; font-weight: 800; }
        .tco-page__error { color: #b91c1c; font-size: 13px; }
        .tco-page__hint { font-size: 12px; color: var(--vf-muted, #6b7280); margin: 8px 0 0; }
      `}</style>
    </div>
  );
};
