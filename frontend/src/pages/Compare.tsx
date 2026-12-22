/**
 * Compare — continuous comparison workspace (no stepper).
 *
 * Canonical schema: every row always renders. Data the maker has not published shows
 * "Không công bố" ("Chưa công bố" for models not yet on sale); verified-absent shows "Không". A unique marker (★)
 * appears only for VERIFIED present-vs-absent splits — never vs unknown.
 * All structured values come from the backend compare API + variant details.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AnimatePresence, motion } from 'framer-motion';
import { useAsync, useLocalStorage } from 'react-use';
import { compareForSession, compareVariants } from '../api/compareApi';
import { getFilters, getVariant, listVehicles } from '../api/catalogApi';
import { useAppStore } from '../store/useAppStore';
import { useAuthStore } from '../store/authStore';
import { apiErrorMessage } from '../lib/api';
import { PageHead } from '../components/layout/PageHead';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { Spinner } from '../components/ui/Spinner';
import { catalogImageFor } from '../lib/media';
import { formatPriceVnd, toUILang } from '../lib/format';
import { VehiclePickerGrid, type PickerFilters, type PickerItem } from '../components/vehicle/VehiclePickerGrid';
import { Modal } from '../components/ui/Modal';
import { fadeUp, staggerParent } from '../lib/motion';
import './CompareStage.css';
import type { CompareResponse, FilterOptions, VariantDetail, VehicleSummary } from '../types/api';

/* Canonical group order + feature mapping (real catalog codes only). */
const FEATURE_GROUPS: Record<string, string[]> = {
  van_hanh: ['regenerative_braking', 'regenerative_braking_3_levels', 'integrated_thermal_management', 'adaptive_fsd_suspension'],
  sac: ['ac_charging', 'dc_fast_charging'],
  ngoai_that: ['led_headlight', 'drl', 'electric_adjustment', 'electric_fold', 'mirror_heating', 'electric_tailgate', 'panoramic_glass_roof'],
  noi_that: ['electric_seat_adjustment', 'seat_heating', 'seat_ventilation', 'rear_seat_fold', 'auto_climate', 'hepa_air_filter', 'multifunction_buttons', 'steering_wheel_heating', 'usb_ports', 'wireless_charging', 'infotainment', 'rear_8_in_display', 'captain_chair_option'],
  an_toan: ['rear_camera', 'camera_360', 'rear_parking_assist', '7_airbags'],
  adas: ['blind_spot_warning', 'rear_cross_traffic_warning', 'emergency_braking_assist', 'adas_highway_assist', 'adaptive_cruise_control', 'traffic_sign_recognition', 'automatic_parking', 'blind_spot_indicator'],
  thong_minh: ['generative_ai_assistant', 'voice_assistant', 'navigation'],
};

const GROUP_ORDER = [
  'tong_quan', 'kich_thuoc', 'van_hanh', 'pin', 'sac',
  'ngoai_that', 'noi_that', 'an_toan', 'adas', 'thong_minh',
] as const;

type GroupId = (typeof GROUP_ORDER)[number];

/* Fact rows per group (backend criterion codes). */
const FACT_ROWS: Record<string, string[]> = {
  tong_quan: ['price_vnd', 'body_type', 'seat_count', 'generation'],
  kich_thuoc: ['cargo_capacity_l', 'curb_weight_kg'],
  van_hanh: ['max_power_kw', 'max_torque_nm'],
  pin: ['battery_capacity_kwh', 'range_km'],
  sac: ['ac_max_kw', 'dc_max_kw'],
};

/* Fact → spec fallback when the numeric fact is missing (same source text). */
const FACT_SPEC_FALLBACK: Record<string, { group: string; row: string }> = {
  max_torque_nm: { group: 'powertrain', row: 'maxTorque' },
  battery_capacity_kwh: { group: 'powertrain', row: 'batteryCapacity' },
  range_km: { group: 'powertrain', row: 'distance' },
  ac_max_kw: { group: 'powertrain', row: 'maxACCharging' },
  dc_max_kw: { group: 'powertrain', row: 'maxDCCharging' },
};

/* Spec-group rows per canonical group (spec_groups payload ids). */
const SPEC_ROWS: Record<string, Array<{ group: string; rows: string[] }>> = {
  kich_thuoc: [{ group: 'dimension', rows: ['length', 'wheelbase', 'croundClearance', 'kurbWeightPayload'] }],
  van_hanh: [{ group: 'powertrain', rows: ['drivetrain', 'frontSuspension', 'rearSuspension', 'steering'] }],
  sac: [{ group: 'powertrain', rows: ['fastChargingTime'] }],
  ngoai_that: [{ group: 'exterior', rows: ['lazang', 'auto', 'drl', 'fogLight', 'followMeHome', 'electricallyFolding', 'electricallyWindow', 'automaticWindshieldWipers', 'sunroof'] }],
  noi_that: [{ group: 'interior', rows: ['numberOfSeats', 'driverSeatAdjustment', '2ndRowFold', 'manuallyAdjustment', 'leatherWrapped', 'informationCenter', 'hud', 'airConditioner', 'airConditionerCabin', 'gps', 'usb', 'wirelessCharger', 'bluetooth', 'audioSystem', 'interiorLight', 'electrochromicInsideRearViewMirror', '230V'] }],
  an_toan: [{ group: 'safety', rows: ['airbagSystem', 'frontBrake', 'rearBrake', 'epd', 'abs', 'ebd', 'ba', 'esc', 'tcs', 'has', 'rom', 'tpms', 'speedDoorLock', 'seatbelt', 'frontParkingSensorAndBlindSpotMonitor', 'rearParkingSensor', 'reverseCamera', '360Camera', 'kickSensor'] }],
  adas: [{ group: 'adas', rows: ['cruiseControl', 'las', 'midlanecontrol', 'recognizingSignals', 'forwardCollisionWarning', 'frontEmergencyAutoBraking', 'rearEmergencyAutoBraking', 'collisionwarningatintersections', 'rearCrossTrafficWarning', 'blindSpotWarning', 'automaticLaneChange', 'drivingSupervision', 'intelligentspeedadjust'] }],
};

function formatFactValue(v: number | string | boolean | string[] | null | undefined, unit?: string | null, lang: 'vi' | 'en' = 'vi'): string | null {
  if (v === null || v === undefined) return null;
  if (typeof v === 'boolean') return null;
  if (Array.isArray(v)) return v.length > 0 ? v.join(', ') : null;
  if (typeof v === 'number') return `${v.toLocaleString(lang === 'en' ? 'en-US' : 'vi-VN')}${unit ? ` ${unit}` : ''}`;
  return v === '' ? null : unit ? `${v} ${unit}` : v;
}

const compareStyles = `
        .cmp { display: flex; flex-direction: column; gap: var(--vf-space-5); max-width: 1200px; margin: 0 auto; padding: 24px 16px 64px; }
        .compare-loading { display: flex; justify-content: center; padding: 80px 0; }
        .cmp__login-hint { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; background: linear-gradient(135deg, var(--vf-blue-50, #eef4ff), #fff); border: 1px solid var(--vf-line, #e5e7eb); border-radius: 14px; padding: 12px 16px; font-size: 14px; }
        .cmp__login-hint p { margin: 0; flex: 1 1 auto; min-width: 200px; font-weight: 600; }
        .cmp__login-actions { display: flex; gap: 8px; }
        .cmp__empty-cta { display: flex; flex-direction: column; align-items: center; gap: 14px; padding: 36px 20px; border: 1px dashed var(--vf-line, #d1d5db); border-radius: 16px; background: var(--vf-surface, #fff); text-align: center; }
        .cmp__empty-hint { margin: 0; color: var(--vf-muted, #6b7280); font-size: 14px; }
        .cmp__choose { background: #0a0a0a !important; color: #fff !important; border: 0 !important; border-radius: 999px !important; min-width: 160px; box-shadow: 0 10px 24px rgba(10,10,10,.16); }
        .cmp__vehicles { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--vf-space-4); align-items: stretch; }
        .cmp__vehicles--1, .cmp__vehicles--staged { grid-template-columns: repeat(3, minmax(0, 1fr)); }
        .cmp__vehicles--2 { grid-template-columns: repeat(2, minmax(0, 1fr)) minmax(190px, .64fr); }
        @media (max-width: 800px) { .cmp__vehicles { grid-template-columns: repeat(auto-fit, minmax(250px, 1fr)); } }
        .cmp__vehicles > div { display: flex; min-width: 0; }
        .cmp__add-card { min-height: 100%; border: 1.5px dashed rgba(10,10,10,.18) !important; background: rgba(255,255,255,.7) !important; box-shadow: none !important; }
        .cmp__add-card .cmp__choose { min-height: 48px; }
        .cmp__add-plus { width: 56px; height: 56px; border-radius: 50%; display: grid; place-items: center; font-size: 28px; font-weight: 300; line-height: 1; border: 1px solid rgba(10,10,10,.2); background: #fff; }
        .cmp__vehicles--staged .cmp__add-card { justify-content: center !important; align-items: center; text-align: center; min-height: 100%; }
        .cmp__card { overflow: hidden; background: var(--vf-surface, #fff); height: 100%; width: 100%; display: flex; flex-direction: column; }
        .cmp__card-visual { position: relative; aspect-ratio: 16 / 9; background: var(--v-surface-muted, #f4f4f5); flex-shrink: 0; }
        .cmp__card-visual .vehicle-image, .cmp__card-visual .cmp__card-photo { position: absolute; inset: 4%; width: 92%; height: 92%; object-fit: contain; }
        .cmp__card-remove { position: absolute; top: 12px; right: 12px; width: 28px; height: 28px; border-radius: 50%; background: var(--vf-surface, #fff); border: 1px solid var(--vf-line, #e5e7eb); cursor: pointer; z-index: 2; }
        .cmp__card-body { padding: var(--vf-space-5); display: flex; flex-direction: column; gap: 6px; flex: 1; }
        .cmp__card-body h3 { margin: 0; }
        .cmp__card-body h3 { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; min-height: 2.6em; line-height: 1.3; }
        .cmp__model { margin: 0; font-size: 12px; text-transform: uppercase; letter-spacing: 0.08em; color: var(--vf-muted, #6b7280); }
        .cmp__sub { margin: 0; font-size: 13px; color: var(--vf-muted, #6b7280); }
        .cmp__price { margin: 4px 0 0; display: flex; flex-direction: row; align-items: baseline; justify-content: space-between; gap: 12px; font-size: 13px; color: var(--vf-muted, #6b7280); }
        .cmp__price strong { font-size: var(--vf-text-xl); font-weight: 800; color: var(--vf-ink, #111); white-space: nowrap; }
        .cmp__card-actions { display: flex; gap: 8px; flex-wrap: wrap; justify-content: center; margin-top: auto; padding-top: 12px; }
        .cmp__add-card { display: flex; flex-direction: column; justify-content: center; }
        .cmp__add-card .vf-card__inner { flex: 1; display: flex; flex-direction: column; gap: 16px; justify-content: center; align-items: center; }
        .cmp__specs { display: flex; flex-direction: column; gap: 12px; scroll-margin-top: var(--v-header-height, 64px); }
        .cmp__specs-bar { position: sticky; top: var(--v-header-height, 64px); z-index: 5; display: flex; flex-direction: column; gap: 10px; padding: 12px 0 10px; background: var(--vf-bg, #fafafa); border-bottom: 1px solid var(--vf-line, #e5e7eb); }
        .cmp__catnav { display: flex; gap: 8px; overflow-x: auto; padding: 2px 2px 4px; scrollbar-width: thin; }
        @media (min-width: 900px) { .cmp__catnav { flex-wrap: wrap; overflow: visible; } }
        .cmp__catnav button { flex: 0 0 auto; border: 1px solid var(--vf-line, #e5e7eb); background: var(--vf-surface, #fff); color: var(--vf-ink, #111); border-radius: 999px; padding: 8px 14px; font-size: 13px; font-weight: 600; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; transition: background-color 160ms ease-out, color 160ms ease-out, border-color 160ms ease-out; }
        .cmp__catnav button:hover { border-color: var(--vf-ink, #111); }
        .cmp__catnav button:focus-visible { outline: 2px solid var(--vf-blue-500, #146cff); outline-offset: 2px; }
        .cmp__catnav button[aria-selected="true"] { background: var(--v-dark, #0b0b0c); color: #fff; border-color: transparent; }
        .cmp__catnav-count { min-width: 18px; padding: 0 5px; border-radius: 999px; background: rgba(20, 108, 255, 0.12); color: var(--vf-blue-600, #0a55e6); font-size: 11px; font-weight: 700; line-height: 18px; text-align: center; }
        .cmp__catnav button[aria-selected="true"] .cmp__catnav-count { background: rgba(255, 255, 255, 0.18); color: #fff; }
        .cmp__diff-toggle { display: inline-flex; gap: 8px; align-items: center; align-self: flex-start; font-size: 14px; font-weight: 600; cursor: pointer; }
        .cmp__section { background: var(--vf-surface, #fff); border: 1px solid var(--vf-line, #e5e7eb); border-radius: 16px; overflow: hidden; }
        .cmp__section-head { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; padding: 16px 20px; border-bottom: 1px solid var(--vf-line-soft, #eef0f3); }
        .cmp__section-head h2 { margin: 0; font-size: 17px; font-weight: 800; color: var(--vf-ink, #111); }
        .cmp__section-head span { font-size: 13px; color: var(--vf-muted, #6b7280); white-space: nowrap; }
        .cmp__section-panel { overflow-x: auto; }
        .cmp__section-empty { margin: 0; padding: 28px 20px; color: var(--vf-muted, #6b7280); font-size: 14px; text-align: center; }
        .cmp__table { width: 100%; border-collapse: collapse; min-width: 620px; table-layout: fixed; }
        .cmp__table th, .cmp__table td { overflow-wrap: anywhere; }
        .cmp__table thead th { position: sticky; top: 0; background: var(--vf-surface, #fff); text-align: left; padding: 12px 20px; font-size: 14px; border-bottom: 1px solid var(--vf-line, #e5e7eb); z-index: 1; }
        .cmp__table tbody th { text-align: left; padding: 12px 20px; color: var(--vf-muted, #6b7280); font-weight: 600; font-size: 13px; width: 240px; vertical-align: top; }
        .cmp__table td { padding: 12px 20px; font-weight: 600; font-size: 14px; vertical-align: top; border-bottom: 1px solid var(--vf-line-soft, #eef0f3); }
        .cmp__table tr.is-diff td { background: linear-gradient(90deg, rgba(20, 108, 255, 0.14), rgba(20, 108, 255, 0.06)); font-weight: 750; border-bottom-color: rgba(20, 108, 255, 0.26); }
        .cmp__measurement-note { display: block; max-width: 34ch; margin-top: 6px; color: var(--vf-muted, #526173); font-size: 12px; line-height: 1.4; font-weight: 500; }
        .cmp__table td.is-missing { color: var(--vf-muted, #6b7280); font-weight: 500; }
        .cmp__regen-nowrap { white-space: nowrap; }
        .cmp__star { color: #b8860b; margin-right: 6px; }
        .cmp__insight { display: flex; align-items: center; gap: 16px; }
        .cmp__insight-icon { width: 48px; height: 48px; border-radius: 12px; background: linear-gradient(135deg, var(--vf-blue-500), var(--vf-blue-700)); color: #fff; display: flex; align-items: center; justify-content: center; font-size: 24px; flex-shrink: 0; }
        .cmp__insight-body { flex: 1; }
        .cmp__insight-body h4 { margin: 0 0 6px; }
        .cmp__insight-body p { margin: 2px 0; font-size: 14px; }
        @media (max-width: 640px) { .cmp__insight { flex-direction: column; text-align: center; } .cmp__table tbody th { width: 160px; } }
      `;

export const Compare = () => {
  const { t, i18n } = useTranslation();
  const lang = toUILang(i18n.language);
  const isEn = lang === 'en';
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

  const catalog = useAsync(() => listVehicles({ page_size: 100, include_inactive: true }), []);
  const bounds = useAsync(() => getFilters().catch(() => null), []);
  const backendSessionId = useAppStore((s) => s.sessionId);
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
    updateUiContext({ page: 'compare', vehicleId: null, variantId: null, variantIds: ids, search: '' });
  }, [updateUiContext, idsKey]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (ids.length < 1) return;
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
    if (searchParams.has('ids')) setPersistedIds(ids);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idsKey]);

  /* Restore mirrored selection when opening without URL ids. */
  useEffect(() => {
    if (!searchParams.has('ids') && persistedIds && persistedIds.length >= 2) {
      setSearchParams({ ids: persistedIds.slice(0, 3).join(',') }, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function setIds(next: string[]) {
    const clean = next.slice(0, 3);
    setPersistedIds(clean);
    setSearchParams(clean.length > 0 ? { ids: clean.join(',') } : {});
  }

  /* ---- Shared visual picker (staged draft + compact filters) ---- */
  const [pickerOpen, setPickerOpen] = useState(false);
  const [draft, setDraft] = useState<string[]>([]);
  const [gridFilters, setGridFilters] = useState<PickerFilters>({ query: '', body: '', seats: '', maxPrice: '' });
  const location = useLocation();
  const autoPickRef = useRef(false);

  // Detail → Compare transfer: pre-tick the chosen variant and open the
  // picker so the user just adds one more xe (single header compare route).
  useEffect(() => {
    const state = location.state as { autoPick?: boolean } | null;
    if (state?.autoPick && ids.length === 1 && !autoPickRef.current) {
      autoPickRef.current = true;
      setDraft([...ids]);
      setPickerOpen(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids.join(',')]);
  const filterBounds: FilterOptions | null = (bounds.value ?? null) as FilterOptions | null;

  const vehicles: VehicleSummary[] = useMemo(() => catalog.value?.items ?? [], [catalog.value]);
  const vehicleById = useMemo(() => new Map(vehicles.map((v) => [v.id, v])), [vehicles]);
  const allVariants = useMemo(() => {
    return vehicles.flatMap((v) =>
      v.variants.map((x) => ({ ...x, vehicleName: v.name, vehicleId: v.id, bodyType: v.body_type, imageUrl: v.primary_image_url })),
    );
  }, [vehicles]);

  const [replacingId, setReplacingId] = useState<string | null>(null);

  function openPicker() {
    setReplacingId(null);
    setDraft([...ids]);
    setGridFilters({ query: '', body: '', seats: '', maxPrice: '' });
    setPickerOpen(true);
  }

  function closePicker() {
    setPickerOpen(false);
    setReplacingId(null);
    setDraft([...ids]);
  }

  // Keep the inline staged draft aligned with the URL selection.
  useEffect(() => {
    if (!pickerOpen) {
      setDraft([...ids]);
      setReplacingId(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idsKey]);

  const pickerItems: PickerItem[] = useMemo(() => {
    const q = gridFilters.query.trim().toLowerCase();
    return allVariants
      .filter((x) => {
        if (q && !`${x.vehicleName} ${x.name} ${x.id}`.toLowerCase().includes(q)) return false;
        if (gridFilters.body && x.bodyType !== gridFilters.body) return false;
        if (gridFilters.seats && x.seat_count !== Number(gridFilters.seats)) return false;
        if (gridFilters.maxPrice && !(x.price_vnd <= Number(gridFilters.maxPrice))) return false;
        return true;
      })
      .map((x) => ({
        id: x.id,
        vehicleId: x.vehicleId,
        vehicleName: x.vehicleName,
        name: x.name,
        price_vnd: x.price_vnd,
        bodyType: x.bodyType,
        seat_count: x.seat_count,
        imageUrl: x.imageUrl,
      }));
  }, [allVariants, gridFilters]);

  function toggleDraft(id: string) {
    if (replacingId) {
      const otherIds = ids.filter((x) => x !== replacingId);
      if (!otherIds.includes(id)) {
        setDraft([id]);
      }
      return;
    }
    setDraft((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 3 ? [...prev, id] : prev));
  }

  const seatCounts = useMemo(
    () => filterBounds?.seat_counts ?? Array.from(new Set(allVariants.map((x) => x.seat_count))).sort() as Array<number | string>,
    [filterBounds, allVariants],
  );

  const pickerGrid = (
    <VehiclePickerGrid
      items={pickerItems}
      selected={draft}
      max={3}
      single={Boolean(replacingId)}
      loading={catalog.loading}
      filters={gridFilters}
      onFiltersChange={setGridFilters}
      bodyTypes={filterBounds?.body_types ?? []}
      seatCounts={seatCounts}
      maxPriceBound={filterBounds?.max_price_vnd ?? null}
      showCta={false}
      onToggle={toggleDraft}
    />
  );

  /* ---- Canonical rows ---- */
  const cmp: CompareResponse | null = result.value ?? null;
  const criteriaByCode = useMemo(() => {
    const map = new Map<string, CompareResponse['criteria'][number]>();
    for (const c of cmp?.criteria ?? []) map.set(c.code, c);
    return map;
  }, [cmp]);

  const specValue = useCallback(
    (variantId: string, groupId: string, rowId: string): string | null => {
      const d = details[variantId];
      const group = d?.spec_groups?.find((g) => g.id === groupId);
      const row = group?.rows.find((r) => r.id === rowId);
      if (!row) return null;
      return row.value ?? null;
    },
    [details],
  );
  const specLabel = useCallback(
    (groupId: string, rowId: string): string => {
      for (const d of Object.values(details)) {
        const row = d?.spec_groups?.find((g) => g.id === groupId)?.rows.find((r) => r.id === rowId);
        if (row) return row.label;
      }
      return rowId;
    },
    [details],
  );

  type Row = {
    key: string;
    label: string;
    cells: Array<{ text: string; missing: boolean; star: boolean }>;
    differs: boolean;
    standard?: string | null;
    note?: string;
  };

  const sections = useMemo(() => {
    if (!cmp) return [];
    const variantIds = cmp.variants.map((v) => v.id);
    const missing = (_id: string) => t('compare.unknownPrice');
    const buildCells = (get: (id: string) => { text: string; missing: boolean; star: boolean }): Row['cells'] =>
      variantIds.map((id) => get(id));

    const factRow = (code: string, label?: string, unit?: string | null): Row => {
      const c = criteriaByCode.get(code);
      const fb = FACT_SPEC_FALLBACK[code];
      const cells = buildCells((id) => {
        const raw = c?.values[id];
        const formatted = formatFactValue(raw as never, unit ?? c?.unit, lang);
        if (formatted !== null) return { text: formatted, missing: false, star: false };
        if (fb) {
          const fallback = specValue(id, fb.group, fb.row);
          if (fallback !== null) return { text: fallback, missing: false, star: false };
        }
        return { text: missing(id), missing: true, star: false };
      });
      const stds = variantIds
        .map((id) => {
          const s = c?.sources?.[id] as Record<string, unknown> | undefined;
          return typeof s?.measurement_standard === 'string' ? s.measurement_standard : null;
        })
        .filter(Boolean);
      const standards = [...new Set(stds)];
      return {
        key: `fact:${code}`,
        label: code === 'range_km' ? t('vehicle.range') : label ?? c?.label ?? code,
        cells,
        differs: c?.differs ?? (cells.some((x) => !x.missing) && cells.some((x) => x.missing)),
        standard: standards.length === 1 ? standards[0] : null,
        note: code === 'range_km' && standards.length > 1
          ? isEn
            ? `These trims use ${standards.join(' and ')}; ranges are not directly comparable.`
            : `Các xe dùng chuẩn đo ${standards.join(' và ')}; quãng đường không thể đối chiếu trực tiếp.`
          : undefined,
      };
    };

    const specRow = (groupId: string, rowId: string): Row => {
      const cells = buildCells((id) => {
        const v = specValue(id, groupId, rowId);
        return v === null ? { text: missing(id), missing: true, star: false } : { text: v, missing: false, star: false };
      });
      const distinct = new Set(cells.map((x) => (x.missing ? '∅' : x.text)));
      return { key: `spec:${groupId}:${rowId}`, label: specLabel(groupId, rowId), cells, differs: distinct.size > 1 };
    };

    const featureRow = (code: string): Row => {
      const c = criteriaByCode.get(`feature:${code}`);
      const states = variantIds.map((id) => {
        const raw = c?.values[id];
        const src = (c?.sources?.[id] ?? {}) as Record<string, unknown>;
        const verified = String(src.verification_status ?? '').toLowerCase() === 'verified';
        if (raw === true && verified) return 'yes' as const;
        if (raw === false && verified) return 'no' as const;
        return 'unknown' as const;
      });
      const hasYes = states.includes('yes');
      const hasNo = states.includes('no');
      const cells = states.map((s, i) => ({
        text: s === 'yes' ? t('showroom.present') : s === 'no' ? t('showroom.absent') : missing(variantIds[i]),
        missing: s === 'unknown',
        star: s === 'yes' && hasNo, // unique only vs verified-absent, never vs unknown
      }));
      return { key: `feature:${code}`, label: c?.label ?? code, cells, differs: hasYes && hasNo };
    };

    const seenSpec = new Set<string>();
    const collectSpec = (groupId: string, rows: string[]): Row[] => {
      const out: Row[] = [];
      // Union across compared variants: a row missing everywhere still renders.
      const union: string[] = [...rows];
      for (const id of variantIds) {
        const d = details[id];
        for (const r of d?.spec_groups?.find((g) => g.id === groupId)?.rows ?? []) {
          if (!union.includes(r.id)) union.push(r.id);
        }
      }
      for (const rowId of union) {
        const key = `${groupId}:${rowId}`;
        if (seenSpec.has(key)) continue;
        seenSpec.add(key);
        out.push(specRow(groupId, rowId));
      }
      return out;
    };

    const defs: Array<{ id: GroupId; rows: Row[] }> = [
      { id: 'tong_quan', rows: (FACT_ROWS.tong_quan ?? []).map((code) => factRow(code)) },
      { id: 'kich_thuoc', rows: [...collectSpec('dimension', SPEC_ROWS.kich_thuoc?.[0]?.rows ?? []), ...(FACT_ROWS.kich_thuoc ?? []).map((code) => factRow(code))] },
      {
        id: 'van_hanh',
        rows: [...(FACT_ROWS.van_hanh ?? []).map((code) => factRow(code)), ...collectSpec('powertrain', SPEC_ROWS.van_hanh?.[0]?.rows ?? []), ...(FEATURE_GROUPS.van_hanh ?? []).map((code) => featureRow(code))],
      },
      { id: 'pin', rows: (FACT_ROWS.pin ?? []).map((code) => factRow(code)) },
      {
        id: 'sac',
        rows: [...(FACT_ROWS.sac ?? []).map((code) => factRow(code)), ...collectSpec('powertrain', SPEC_ROWS.sac?.[0]?.rows ?? []), ...(FEATURE_GROUPS.sac ?? []).map((code) => featureRow(code))],
      },
      {
        id: 'ngoai_that',
        rows: [...collectSpec('exterior', SPEC_ROWS.ngoai_that?.[0]?.rows ?? []), ...(FEATURE_GROUPS.ngoai_that ?? []).map((code) => featureRow(code))],
      },
      {
        id: 'noi_that',
        rows: [...collectSpec('interior', SPEC_ROWS.noi_that?.[0]?.rows ?? []), ...(FEATURE_GROUPS.noi_that ?? []).map((code) => featureRow(code))],
      },
      {
        id: 'an_toan',
        rows: [...collectSpec('safety', SPEC_ROWS.an_toan?.[0]?.rows ?? []), ...(FEATURE_GROUPS.an_toan ?? []).map((code) => featureRow(code))],
      },
      {
        id: 'adas',
        rows: [...collectSpec('adas', SPEC_ROWS.adas?.[0]?.rows ?? []), ...(FEATURE_GROUPS.adas ?? []).map((code) => featureRow(code))],
      },
      { id: 'thong_minh', rows: (FEATURE_GROUPS.thong_minh ?? []).map((code) => featureRow(code)) },
    ];
    return defs;
  }, [cmp, criteriaByCode, details, specValue, specLabel, t, lang, isEn]);

  const [onlyDifferences, setOnlyDifferences] = useState(false);
  const [activeGroup, setActiveGroup] = useState<GroupId>('tong_quan');
  const specsRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  /* Tabs swap the table in place. Only pull the bar back up when the reader had
     scrolled past it, so a shorter table never leaves them below the content. */
  function selectGroup(id: GroupId, focus = false) {
    setActiveGroup(id);
    if (focus) tabRefs.current[id]?.focus();
    const el = specsRef.current;
    if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: 'start' });
  }

  function onTabKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
    const i = GROUP_ORDER.indexOf(activeGroup);
    const next =
      e.key === 'ArrowRight' ? GROUP_ORDER[(i + 1) % GROUP_ORDER.length]
      : e.key === 'ArrowLeft' ? GROUP_ORDER[(i - 1 + GROUP_ORDER.length) % GROUP_ORDER.length]
      : e.key === 'Home' ? GROUP_ORDER[0]
      : e.key === 'End' ? GROUP_ORDER[GROUP_ORDER.length - 1]
      : null;
    if (!next) return;
    e.preventDefault();
    selectGroup(next, true);
  }

  const groupLabel = (id: GroupId): string =>
    t(`compare.groups.${id}`);

  const tcoHref = `/tco?variants=${ids.join(',')}`;
  const visibleSections = sections.map((s) => ({
    ...s,
    rows: s.rows.filter((r) => !onlyDifferences || r.differs),
  }));

  const isReplaceValid = Boolean(
    replacingId &&
    draft.length === 1 &&
    draft[0] !== replacingId &&
    !ids.filter((x) => x !== replacingId).includes(draft[0])
  );

  const picker = (
    <Modal
      isOpen={pickerOpen}
      onClose={closePicker}
      title={replacingId ? t('compare.replaceTitle') : t('compare.pickerTitle')}
      size="xl"
      footer={
        <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
          {replacingId ? (
            <>
              <span style={{ fontSize: 13, color: 'var(--vf-muted, #6b7280)' }}>
                {draft[0] === replacingId ? 'Chọn 1 xe trong danh sách để thay thế' : 'Đã chọn xe mới thay thế'}
              </span>
              <Button
                variant="primary"
                size="lg"
                disabled={!isReplaceValid}
                onClick={() => {
                  const next = ids.map((id) => (id === replacingId ? draft[0] : id));
                  setIds(next);
                  closePicker();
                }}
              >
                {t('compare.confirmReplace')}
              </Button>
            </>
          ) : (
            <>
              <span style={{ fontSize: 13, color: 'var(--vf-muted, #6b7280)' }}>
                {draft.length}/3
              </span>
              <Button variant="primary" size="lg" disabled={draft.length < 2} onClick={() => { setIds(draft); closePicker(); }}>
                {t('compare.compareCta')}{draft.length >= 2 ? ` (${draft.length})` : ''}
              </Button>
            </>
          )}
        </div>
      }>
      {pickerGrid}
    </Modal>
  );

  const loginHint = null;

  /* ---- Selection state (< 2 ids): showroom stage with three slots; the picker lives in the modal ---- */
  if (ids.length < 2) {
    const staged = ids.map((id) => details[id]).filter(Boolean) as VariantDetail[];
    return (
      <div className="cmp-stage">
        <motion.div className="cmp-stage__inner" variants={staggerParent(0.08, 0.05)} initial="hidden" animate="show">
          <motion.header className="cmp-stage__head" variants={fadeUp}>
            <span className="cmp-stage__eyebrow">{t('compare.stageEyebrow')}</span>
            <h1 className="cmp-stage__title">{t('compare.stageTitle')}</h1>
            <p className="cmp-stage__lede">{t('compare.stageLede')}</p>
          </motion.header>

          <motion.ol className="cmp-stage__slots" variants={fadeUp} aria-label={t('compare.slots')}>
            {[0, 1, 2].map((i) => {
              const d = staged[i];
              const isNext = !d && i === staged.length;
              return (
                <li key={d?.id ?? `slot-${i}`} className={`cmp-stage__slot${d ? ' is-filled' : ''}${isNext ? ' is-next' : ''}`}>
                  {i > 0 && <span className="cmp-stage__vs" aria-hidden="true">VS</span>}
                  {d ? (
                    <div className="cmp-stage__car">
                      <button className="cmp-stage__remove" aria-label={t('compare.remove', { v: d.name })} onClick={() => setIds(ids.filter((x) => x !== d.id))}>×</button>
                      <img src={catalogImageFor(d.vehicle_id, d.assets.find((a) => a.asset_type === 'CATALOG_PRIMARY')?.url) ?? ''} alt={d.name} decoding="async" />
                      <p className="cmp-stage__model">{vehicleById.get(d.vehicle_id)?.name ?? d.vehicle_id}</p>
                      <h3>{d.name}</h3>
                      <p className="cmp-stage__price">{typeof d.price_vnd === 'number' ? formatPriceVnd(d.price_vnd, lang) : t('compare.unknownPrice')}</p>
                      <Link className="cmp-stage__link" to={`/vehicles/${d.vehicle_id}?variant=${d.id}`}>{t('compare.detailCta')}</Link>
                    </div>
                  ) : (
                    <button type="button" className="cmp-stage__empty" onClick={openPicker} aria-label={t('compare.addSlot', { n: i + 1 })}>
                      <span className="cmp-stage__plus" aria-hidden="true">+</span>
                      <span className="cmp-stage__slot-label" aria-hidden="true">{t('compare.slotLabel', { n: i + 1 })}</span>
                    </button>
                  )}
                </li>
              );
            })}
          </motion.ol>

          <motion.div className="cmp-stage__actions" variants={fadeUp}>
            <button type="button" className="cmp-stage__cta cmp__choose-stage" onClick={openPicker}>
              {t('compare.openPicker')}<span aria-hidden="true" className="cmp-stage__cta-arrow">→</span>
            </button>
            <p className="cmp-stage__hint">
              {staged.length === 1
                ? t('compare.needOneMore')
                : t('compare.stageHint')}
            </p>
          </motion.div>

          <motion.ul className="cmp-stage__criteria" variants={fadeUp} aria-label={t('compare.sections')}>
            {['Giá niêm yết', 'Pin & quãng đường', 'Sạc nhanh', 'Kích thước', 'Nội thất', 'ADAS & an toàn'].map((c) => <li key={c}>{c}</li>)}
          </motion.ul>
        </motion.div>
        {picker}
      </div>
    );
  }

  if (result.loading || catalog.loading) {
    return (
      <div className="compare-loading">
        <Spinner size={40} label={t('compare.loading')} />
      </div>
    );
  }

  if (result.error || !cmp) {
    return (
      <EmptyState
        icon="⚠️"
        title={t('compare.failTitle')}
        description={result.error ? apiErrorMessage(result.error) : undefined}
        action={
          <div style={{ display: 'flex', gap: 8 }}>
            <Button variant="secondary" onClick={() => setIds([])}>
              {t('compare.reselect')}
            </Button>
            <Link to="/catalog">
              <Button variant="primary">{t('compare.catalogBtn')}</Button>
            </Link>
          </div>
        }
      />
    );
  }

  return (
    <div className="cmp">
      <PageHead
        eyebrow={t('compare.count', { n: cmp.variants.length })}
        title={t('compare.title')}
        actions={
          <Button
            variant="ai"
            onClick={() => {
              const carNames = cmp?.variants.map((v) => v.name).join(isEn ? ' and ' : ' và ');
              const prompt = carNames
                ? isEn
                  ? `Compare the differences between ${carNames} in detail, especially specs, price and who each suits.`
                  : `So sánh chi tiết sự khác biệt giữa ${carNames} giúp tôi, đặc biệt về thông số kỹ thuật, giá bán và đối tượng phù hợp.`
                : 'So sánh chi tiết các mẫu xe đang chọn giúp tôi';
              window.dispatchEvent(new CustomEvent('p088:ask-ai', { detail: { prompt } }));
            }}
            leadingIcon={<span>✦</span>}
          >
            {t('compare.askAi')}
          </Button>
        }
      />
      {loginHint}

      {/* Selected vehicle headers */}
      <motion.div className={`cmp__vehicles cmp__vehicles--${cmp.variants.length}`} variants={staggerParent(0.08, 0.05)} initial="hidden" animate="show">
        <AnimatePresence initial={false}>
        {cmp.variants.map((v) => {
          const d = details[v.id];
          const vehicle = d ? vehicleById.get(d.vehicle_id) : undefined;
          return (
            <motion.div key={v.id} variants={fadeUp}>
              <Card variant="elevated" padding="none" className="cmp__card">
                <div className="cmp__card-visual">
                  {/* Same signature-paint image as the catalog and the header menu. */}
                  <img className="cmp__card-photo" src={catalogImageFor(d?.vehicle_id ?? v.id, d?.assets.find((a) => a.asset_type === 'CATALOG_PRIMARY')?.url) ?? ''} alt={v.name} loading="lazy" decoding="async" />
                  <button
                    className="cmp__card-remove"
                    aria-label={t('compare.remove', { v: v.name })}
                    onClick={() => setIds(ids.filter((x) => x !== v.id))}
                  >
                    ×
                  </button>
                </div>
                <div className="cmp__card-body">
                  <p className="cmp__model">{vehicle?.name ?? d?.vehicle_id ?? ''}</p>
                  <h3>{v.name}</h3>
                  <p className="cmp__sub">
                    {[vehicle?.body_type, typeof v.seat_count === 'number' ? t('catalog.seatsExact', { v: v.seat_count }) : null].filter(Boolean).join(' · ') || t('compare.unknownPrice')}
                  </p>
                  <p className="cmp__price">
                    <span>{t('compare.price')}</span>
                    <strong>{typeof v.price_vnd === 'number' ? formatPriceVnd(v.price_vnd, lang) : t('compare.unknownPrice')}</strong>
                  </p>
                  <div className="cmp__card-actions">
                    {d?.vehicle_id && (
                      <Link to={`/vehicles/${d.vehicle_id}?variant=${v.id}`}>
                        <Button variant="secondary">{t('compare.detailCta')}</Button>
                      </Link>
                    )}
                    <Link to={`/test-drive?variant=${encodeURIComponent(v.id)}`}><Button variant="secondary">{t('compare.driveCta')}</Button></Link>
                  </div>
                </div>
              </Card>
            </motion.div>
          );
        })}
        </AnimatePresence>
        {ids.length < 3 && (
          <Card variant="outlined" padding="lg" className="cmp__add-card">
            <span className="cmp__add-plus" aria-hidden="true">+</span>
            <Button variant="secondary" className="cmp__choose" onClick={openPicker}>{t('compare.openPicker')}</Button>
          </Card>
        )}
      </motion.div>
      {picker}

      {/* Spec groups as tabs: the chosen group's table renders right under the bar. */}
      <div className="cmp__specs" ref={specsRef}>
        <div className="cmp__specs-bar">
          <div className="cmp__catnav" role="tablist" aria-label={t('compare.sections')}>
            {visibleSections.map((s) => {
              const selected = s.id === activeGroup;
              const diffCount = s.rows.filter((r) => r.differs).length;
              return (
                <button
                  key={s.id}
                  ref={(el) => { tabRefs.current[s.id] = el; }}
                  type="button"
                  role="tab"
                  id={`cmp-tab-${s.id}`}
                  aria-selected={selected}
                  aria-controls={`cmp-panel-${s.id}`}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => selectGroup(s.id)}
                  onKeyDown={onTabKeyDown}
                >
                  {groupLabel(s.id)}
                  {onlyDifferences && diffCount > 0 && <span className="cmp__catnav-count">{diffCount}</span>}
                </button>
              );
            })}
          </div>
          <label className="cmp__diff-toggle">
            <input type="checkbox" checked={onlyDifferences} onChange={(e) => setOnlyDifferences(e.target.checked)} />
            {t('compare.onlyDiff')}
          </label>
        </div>

        {visibleSections.filter((s) => s.id === activeGroup).map((s) => (
          <motion.section
            key={s.id}
            className="cmp__section"
            role="tabpanel"
            id={`cmp-panel-${s.id}`}
            aria-labelledby={`cmp-tab-${s.id}`}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
          >
            <header className="cmp__section-head">
              <h2>{groupLabel(s.id)}</h2>
              <span>{t('compare.rowCount', { n: s.rows.length })}</span>
            </header>
            {s.rows.length === 0 ? (
              <p className="cmp__section-empty">{t('compare.noDiffInGroup')}</p>
            ) : (
              <div className="cmp__section-panel">
                <table className="cmp__table" style={{ minWidth: `${240 + cmp.variants.length * 230}px` }}>
                  <thead>
                    <tr>
                      <th scope="col">{t('compare.specCol')}</th>
                      {cmp.variants.map((v) => (
                        <th scope="col" key={v.id}>{v.name}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {s.rows.map((r) => (
                      <tr key={r.key} className={r.differs ? 'is-diff' : undefined}>
                        <th scope="row">
                          {r.label}
                          {r.standard ? <small> ({r.standard})</small> : null}
                          {r.note ? <small className="cmp__measurement-note">{r.note}</small> : null}
                        </th>
                        {r.cells.map((cell, ci) => (
                          <td key={ci} className={cell.missing ? 'is-missing' : undefined}>
                            {cell.star && <span className="cmp__star" role="img" aria-label={t('compare.uniqueDiff')}>★</span>}
                            {cell.text.includes('Phanh tái tạo năng lượng 3 cấp độ')
                              ? <span className="cmp__regen-nowrap">{cell.text}</span>
                              : cell.text}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </motion.section>
        ))}
      </div>

      {/* Personalized insights from backend */}
      {cmp.insights.length > 0 && (
        <Card variant="gradient" padding="lg" className="cmp__insight">
          <div className="cmp__insight-icon">✦</div>
          <div className="cmp__insight-body">
            <h4>{t('compare.insights')}</h4>
            {cmp.insights.map((insight, i) => (
              <p key={i}>{insight}</p>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Link to={tcoHref}>
              <Button variant="primary">{t('nav.tco')}</Button>
            </Link>
            <Button variant="secondary" onClick={() => toggleAiDrawer(true)}>
              {t('compare.consultNow')}
            </Button>
          </div>
        </Card>
      )}

      <style>{compareStyles}</style>
    </div>
  );
};
