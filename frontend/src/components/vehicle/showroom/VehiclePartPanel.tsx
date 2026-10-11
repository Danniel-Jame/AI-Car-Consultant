/**
 * VehiclePartPanel — Vehicle Intelligence product panel (NOT a chatbot).
 *
 * Render order (never blocks interaction):
 *  1. deterministic verified data from the Part API (100–300ms);
 *  2. AI Insight from the vehicle-intelligence namespace (500ms+, cancellable,
 *     newest-context-wins; failure leaves verified data intact).
 *
 * Chatbot contact happens ONLY through the explicit [Hỏi trợ lý tư vấn]
 * handoff, which prefills the Sales Advisor composer — ChatState itself
 * is never written by this panel.
 */
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AnimatePresence, motion } from 'framer-motion';
import { useAsync } from 'react-use';
import { getVehicleParts, listVehicles, type VehicleParts } from '../../../api/catalogApi';
import {
  comparePart,
  explainPart,
  queryPart,
  type ComparePartResponse,
  type ExperienceQA,
  type IntelSource,
} from '../../../api/vehicleIntelApi';
import { useAppStore } from '../../../store/useAppStore';
import { useCopilot } from '../../ai/useCopilot';
import { emitShowroomEvent } from '../../../lib/showroomEvents';
import { buildPartSnapshot } from '../../../lib/partSnapshot';
import { apiErrorMessage, ApiError } from '../../../lib/api';
import { messageIn } from '../../../lib/motion';
import { Modal } from '../../ui/Modal';
import { Button } from '../../ui/Button';
import {
  VehiclePickerGrid,
  type PickerFilters,
  type PickerItem,
} from '../../vehicle/VehiclePickerGrid';

interface Props {
  vehicleId: string;
  vehicleName: string;
  variantId: string;
  variantName: string;
  partId: string;
  suggestedQuestion?: string;
  experienceMode: 'explore' | 'interior';
  onClose: () => void;
}

type InsightState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; text: string | null; cached: boolean; sources: IntelSource[] }
  | { status: 'error'; message: string };

export function VehiclePartPanel({
  vehicleId,
  vehicleName,
  variantId,
  variantName,
  partId,
  suggestedQuestion,
  experienceMode,
  onClose,
}: Props) {
  const { t } = useTranslation();
  const updateUiContext = useAppStore((s) => s.updateUiContext);
  const copilot = useCopilot();

  const parts = useAsync(() => getVehicleParts(vehicleId, variantId), [vehicleId, variantId]);
  const part = parts.value?.parts.find((p: VehicleParts['parts'][number]) => p.id === partId) ?? null;
  const snapshot = part ? buildPartSnapshot(part) : null;

  const [insight, setInsight] = useState<InsightState>({ status: 'idle' });
  const [qa, setQa] = useState<ExperienceQA[]>([]);
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [compare, setCompare] = useState<ComparePartResponse | null>(null);
  const [comparing, setComparing] = useState(false);
  const [compareError, setCompareError] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerItems, setPickerItems] = useState<PickerItem[]>([]);
  const [pickerLoading, setPickerLoading] = useState(false);
  const [draft, setDraft] = useState<string>('');
  const [gridFilters, setGridFilters] = useState<PickerFilters>({ query: '', body: '', seats: '', maxPrice: '' });
  const requestVersion = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  // AI Insight: auto-fetch per part context, cancellable, newest wins.
  useEffect(() => {
    const version = ++requestVersion.current;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setInsight({ status: 'loading' });
    setQa([]);
    setCompare(null);
    setCompareError(null);
    explainPart(vehicleId, variantId, partId, { signal: controller.signal })
      .then((res) => {
        if (requestVersion.current !== version) return;
        setInsight({ status: 'ready', text: res.ai_explanation ?? null, cached: res.cached, sources: res.sources ?? [] });
      })
      .catch((err: unknown) => {
        if (requestVersion.current !== version) return;
        if (err instanceof ApiError && err.code === 'ABORTED') return;
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setInsight({ status: 'error', message: apiErrorMessage(err) });
      });
    return () => controller.abort();
  }, [vehicleId, variantId, partId]);

  async function askMore() {
    const q = question.trim();
    if (!q || asking) return;
    setAsking(true);
    try {
      const res = await queryPart(vehicleId, variantId, partId, q, qa);
      if (res.answer) {
        setQa((prev) => [...prev.slice(-5), { question: q, answer: res.answer as string }]);
        setQuestion('');
        emitShowroomEvent('vehicle_part_ai_question', {
          vehicle_id: vehicleId,
          variant_id: variantId,
          part_id: partId,
          experience_mode: experienceMode,
          metadata: { interaction_origin: 'part_navigator' },
        });
      }
    } catch (err) {
      setQa((prev) => [...prev, { question: q, answer: t('showroom.insightError') }]);
      void err;
    } finally {
      setAsking(false);
    }
  }

  async function openPicker() {
    setPickerOpen(true);
    setDraft('');
    if (pickerItems.length > 0) return;
    setPickerLoading(true);
    try {
      const data = await listVehicles({ page_size: 100, include_inactive: true });
      const items: PickerItem[] = [];
      for (const veh of data.items ?? []) {
        if (veh.id === 'vinbus') continue;
        for (const v of veh.variants ?? []) {
          if (v.id === variantId) continue;
          items.push({
            id: v.id,
            vehicleId: veh.id,
            vehicleName: veh.name,
            name: v.name,
            price_vnd: v.price_vnd,
            bodyType: veh.body_type ?? null,
            seat_count: v.seat_count,
            imageUrl: veh.primary_image_url ?? null,
          });
        }
      }
      setPickerItems(items);
    } catch {
      setPickerItems([]);
    } finally {
      setPickerLoading(false);
    }
  }

  async function runCompare() {
    if (!draft || comparing) return;
    const other = pickerItems.find((i) => i.id === draft);
    if (!other) return;
    setPickerOpen(false);
    setComparing(true);
    setCompareError(null);
    try {
      const res = await comparePart(vehicleId, variantId, partId, other.vehicleId, other.id);
      setCompare(res);
    } catch (err) {
      setCompareError(apiErrorMessage(err));
    } finally {
      setComparing(false);
    }
  }

  /** Explicit handoff: prefill the Sales Advisor composer, user confirms. */
  function handoffToAdvisor() {
    const contextLine = t('showroom.handoffLine', {
      part: part?.name ?? partId,
      vehicle: vehicleName,
      variant: variantName,
    });
    updateUiContext({ selectedPart: { part_id: partId, name: part?.name ?? partId } });
    copilot.open();
    copilot.setInputText(`${contextLine} `);
    onClose();
  }

  return (
    <motion.section
      className="sr-panel"
      aria-label={part?.name ?? partId}
      variants={messageIn}
      initial="hidden"
      animate="show"
    >
      <div className="sr-panel__head">
        <div>
          <span className="v-eyebrow">{t('showroom.verifiedFacts')}</span>
          <h3>{part?.name ?? partId}</h3>
        </div>
        <button type="button" className="sr-panel__close" onClick={onClose} aria-label={t('showroom.closePanel')}>
          ×
        </button>
      </div>

      {parts.loading && <p className="sr-panel__muted">{t('showroom.loadingParts')}</p>}
      {parts.error && <p className="sr-panel__error" role="alert">{t('showroom.loadError')}</p>}

      {!parts.loading && !parts.error && !part && (
        <p className="sr-panel__muted">{t('showroom.noVerifiedInfo')}</p>
      )}

      {snapshot && (
        <>
          {part?.description && <p className="sr-panel__desc">{part.description}</p>}
          {snapshot.present.length > 0 && (
            <div className="sr-panel__group">
              <h4>{t('showroom.equippedFeatures')}</h4>
              <ul>
                {snapshot.present.map((name) => (
                  <li key={name}><span className="sr-pill sr-pill--yes" aria-hidden="true">✓</span> {name} — {t('showroom.present')}</li>
                ))}
              </ul>
            </div>
          )}
          {snapshot.absent.length > 0 && (
            <div className="sr-panel__group">
              <ul>
                {snapshot.absent.map((name) => (
                  <li key={name}><span className="sr-pill sr-pill--no" aria-hidden="true">–</span> {name} — {t('showroom.absent')}</li>
                ))}
              </ul>
            </div>
          )}
          {snapshot.specs.length > 0 && (
            <div className="sr-panel__group">
              <h4>{t('showroom.verifiedFacts')}</h4>
              <dl className="sr-panel__specs">
                {snapshot.specs.map((line, i) => (
                  <div key={i}><dd>{line}</dd></div>
                ))}
              </dl>
            </div>
          )}
          {snapshot.present.length === 0 && snapshot.specs.length === 0 && (
            <p className="sr-panel__muted">{t('showroom.noVerifiedInfo')}</p>
          )}
        </>
      )}

      {/* AI Insight — enrichment only; verified data above never depends on it. */}
      <div className="sr-panel__group" aria-live="polite">
        <h4>{t('showroom.aiInsight')}</h4>
        {insight.status === 'loading' && <p className="sr-panel__muted">{t('showroom.insightLoading')}</p>}
        {insight.status === 'error' && (
          <p className="sr-panel__error" role="alert">{t('showroom.insightError')}</p>
        )}
        {insight.status === 'ready' && insight.text && <p className="sr-panel__desc">{insight.text}</p>}
        {insight.status === 'ready' && insight.sources.length > 0 && (
          <p className="sr-panel__muted">
            {t('showroom.sourcesLabel')}: {insight.sources.map((s) => s.name).join('; ')}
          </p>
        )}
        {insight.status === 'ready' && !insight.text && (
          <p className="sr-panel__muted">{t('showroom.noVerifiedInfo')}</p>
        )}
        {qa.map((item, i) => (
          <div key={i} className="sr-qa">
            <p className="sr-qa__q">{item.question}</p>
            <p className="sr-qa__a">{item.answer}</p>
          </div>
        ))}
        <div className="sr-askrow">
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={suggestedQuestion ?? t('showroom.askMorePh')}
            aria-label={t('showroom.askMore')}
            maxLength={500}
            onKeyDown={(e) => { if (e.key === 'Enter') void askMore(); }}
          />
          <button type="button" className="v-pillbtn" disabled={asking || !question.trim()} onClick={() => void askMore()}>
            {t('showroom.askMore')}
          </button>
        </div>
      </div>

      {/* Same-part comparison (deterministic diff + AI summary). */}
      <AnimatePresence initial={false}>
        {(compare || comparing || compareError) && (
          <motion.div
            className="sr-panel__group"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
          >
            <h4>{t('showroom.compareTitle')}</h4>
            {comparing && <p className="sr-panel__muted">{t('showroom.loadingParts')}</p>}
            {compareError && <p className="sr-panel__error" role="alert">{compareError}</p>}
            {compare && (
              <>
                <p className="sr-panel__desc">
                  {compare.left.variant_name} ↔ {compare.right.variant_name}
                </p>
                {compare.common_present.length > 0 && (
                  <p className="sr-panel__desc">✓ {compare.common_present.join('; ')}</p>
                )}
                {compare.only_left.length > 0 && (
                  <p className="sr-panel__desc">{compare.left.variant_name}: +{compare.only_left.join('; ')}</p>
                )}
                {compare.only_right.length > 0 && (
                  <p className="sr-panel__desc">{compare.right.variant_name}: +{compare.only_right.join('; ')}</p>
                )}
                {compare.ai_explanation && <p className="sr-panel__desc">{compare.ai_explanation}</p>}
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="sr-panel__actions">
        <button type="button" className="v-pillbtn" onClick={() => void openPicker()}>
          {t('showroom.compareWith')}
        </button>
        <button type="button" className="v-btn" onClick={handoffToAdvisor}>
          {t('showroom.askAdvisor')} <span className="v-btn__arrow" aria-hidden="true">→</span>
        </button>
      </div>

      <Modal
        isOpen={pickerOpen}
        onClose={() => setPickerOpen(false)}
        title={t('showroom.pickVariant')}
        size="xl"
        footer={
          <Button variant="primary" size="lg" disabled={!draft} onClick={() => void runCompare()}>
            {t('showroom.compareWith')}
          </Button>
        }
      >
        <VehiclePickerGrid
          items={pickerItems}
          selected={draft ? [draft] : []}
          max={1}
          single
          loading={pickerLoading}
          filters={gridFilters}
          onFiltersChange={setGridFilters}
          bodyTypes={[]}
          seatCounts={[]}
          maxPriceBound={null}
          showCta={false}
          onToggle={(id) => setDraft((cur) => (cur === id ? cur : id))}
          labelledBy={t('showroom.pickVariant')}
        />
      </Modal>
    </motion.section>
  );
}
