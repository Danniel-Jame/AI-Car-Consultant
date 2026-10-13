/**
 * Catalog — inventory reference language: editorial header, left filter
 * rail (~20%), quick tabs, 2-column chromeless vehicle entries.
 * All filter state is backend-backed with URL sync.
 */
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AnimatePresence, motion, useReducedMotion, useScroll, useTransform } from 'framer-motion';
import { useAppStore } from '../store/useAppStore';
import {
  getFilters,
  getVehicle,
  listVehicles,
  type CatalogFilters,
} from '../api/catalogApi';
import type { FilterOptions, VehicleColor, VehicleSummary } from '../types/api';
import { Button } from '../components/ui/Button';
import { Spinner } from '../components/ui/Spinner';
import { EmptyState } from '../components/ui/EmptyState';
import { InventoryItem } from '../components/catalog/InventoryItem';
import { FilterSidebar } from '../components/catalog/FilterSidebar';
import { QuickTabs } from '../components/catalog/QuickTabs';
import { formatPriceVnd } from '../lib/format';
import { bodyTypeVi } from '../lib/catalogLabels';
import { fadeOnly, prefersSimplifiedMotion, staggerParent } from '../lib/motion';
import { HeroKpi } from '../components/home/HeroKpi';
import { HeroSearch } from '../components/home/HeroSearch';
import { RevealText } from '../components/home/RevealText';
import { consolidateColors } from '../lib/colorUtils';
import './Catalog.css';

function filtersFromParams(params: URLSearchParams): CatalogFilters {
  const num = (key: string) => (params.get(key) ? Number(params.get(key)) : undefined);
  const multi = params.getAll('features');
  const legacy = params.get('feature');
  return {
    body_type: params.get('body_type') ?? undefined,
    max_price: num('max_price'),
    seat_count: num('seat_count'),
    min_seats: num('min_seats'),
    min_range_km: num('min_range_km'),
    features: multi.length > 0 ? multi : legacy ? [legacy] : undefined,
    sort: (params.get('sort') as CatalogFilters['sort']) ?? 'price_asc',
  };
}

export const Catalog = () => {
  const { t } = useTranslation();
  const { updateUiContext, setStage } = useAppStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const [vehicles, setVehicles] = useState<VehicleSummary[]>([]);
  const [catalogPage, setCatalogPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [bounds, setBounds] = useState<FilterOptions | null>(null);
  const [filters, setFilters] = useState<CatalogFilters>(() => filtersFromParams(searchParams));
  // Links from elsewhere (header menu, home) can change the URL while this page is open.
  const ownParams = useRef(searchParams.toString());
  useEffect(() => {
    const raw = searchParams.toString();
    if (raw === ownParams.current) return;
    ownParams.current = raw;
    setFilters(filtersFromParams(searchParams));
    setSearch(searchParams.get('q') ?? '');
    setCatalogPage(1);
  }, [searchParams]);
  const [search, setSearch] = useState(() => searchParams.get('q') ?? '');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [colorMap, setColorMap] = useState<Record<string, VehicleColor[]>>({});
  const fetchedColors = useRef<Set<string>>(new Set());
  const catalogResultsRef = useRef<HTMLDivElement>(null);
  const previousPage = useRef(catalogPage);

  // Showroom hero scroll parallax — matching homepage cinematic behavior
  const heroRef = useRef<HTMLElement>(null);
  const reduceMotion = useReducedMotion();
  const [simplified] = useState(() => prefersSimplifiedMotion());
  const { scrollYProgress } = useScroll({ target: heroRef, offset: ['start start', 'end start'] });
  const heroBgScale = useTransform(scrollYProgress, [0, 0.3], [1, 1.03]);
  const heroBgY = useTransform(scrollYProgress, [0, 0.3], [0, -24]);
  const heroCopyOpacity = useTransform(scrollYProgress, [0, 0.3], [1, 0.25]);
  const heroMotionOff = reduceMotion || simplified;

  useEffect(() => {
    if (!sheetOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSheetOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [sheetOpen]);

  useEffect(() => {
    updateUiContext({ page: 'catalog', vehicleId: null, variantId: null, variantIds: [], search });
    setStage('explore');
  }, [updateUiContext, setStage, search]);

  useEffect(() => {
    if (previousPage.current === catalogPage) return;
    previousPage.current = catalogPage;
    const frame = requestAnimationFrame(() => {
      catalogResultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    return () => cancelAnimationFrame(frame);
  }, [catalogPage]);

  useEffect(() => {
    let cancelled = false;
    getFilters()
      .then((b) => {
        if (!cancelled) setBounds(b);
      })
      .catch(() => {
        // bounds are progressive enhancement; filters still work
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await listVehicles({ page_size: 50, include_inactive: true, ...filters });
        // Bus is a separate public-transit product line, not a retail car in this catalog.
        setVehicles(data.items.filter((vehicle) => vehicle.id !== 'vinbus'));
      } catch (err) {
        console.error('Failed to load catalog:', err);
        setError(t('catalog.loadError'));
        setVehicles([]);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [filters, t]);

  // The summary API omits colors; fetch the count from each listed detail.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const missing = vehicles.filter((v) => !fetchedColors.current.has(v.id));
      if (missing.length === 0) return;
      for (const v of missing) fetchedColors.current.add(v.id);
      const entries = await Promise.all(
        missing.map(async (v) => {
          try {
            const detail = await getVehicle(v.id);
            const exterior = consolidateColors((detail.colors ?? []).filter((c) => c.color_type !== 'interior'));
            return [v.id, exterior] as const;
          } catch {
            return null;
          }
        }),
      );
      if (cancelled) return;
      const next: Record<string, VehicleColor[]> = {};
      for (const e of entries) if (e) next[e[0]] = e[1];
      if (Object.keys(next).length > 0) setColorMap((prev) => ({ ...prev, ...next }));
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vehicles]);

  const applyFilters = (next: CatalogFilters) => {
    setCatalogPage(1);
    const clean: Record<string, string | string[]> = {};
    for (const [k, v] of Object.entries(next)) {
      if (v === undefined) continue;
      clean[k] = Array.isArray(v) ? v.map(String) : String(v);
    }
    const q = searchParams.get('q');
    if (q) clean.q = q;
    ownParams.current = new URLSearchParams(Object.entries(clean).flatMap(([k, v]) => (Array.isArray(v) ? v.map((x) => [k, x]) : [[k, v]]))).toString();
    setSearchParams(clean, { replace: true });
    setFilters(next);
  };

  const clearFilters = () => applyFilters({ sort: 'price_asc' });

  // The search text lives in the URL too (?q=), so menu links can open a pre-filtered list.
  const changeSearch = (value: string) => {
    setSearch(value);
    setCatalogPage(1);
    const next = new URLSearchParams(searchParams);
    if (value.trim()) next.set('q', value); else next.delete('q');
    ownParams.current = next.toString();
    setSearchParams(next, { replace: true });
  };



  if (error) {
    return (
      <EmptyState
        icon="⚠️"
        title={t('catalog.errorTitle')}
        description={error}
        action={<Button variant="primary" onClick={() => applyFilters({})}>{t('common.retry')}</Button>}
      />
    );
  }

  const firstLoad = loading && vehicles.length === 0;

  // Body-type tabs follow real data: backend bounds first, otherwise the
  // body types present in the loaded vehicles (old backend / failed bounds).
  const bodyTypes =
    bounds?.body_types?.length
      ? bounds.body_types
      : Array.from(
          new Set(
            vehicles
              .map((v) => v.body_type)
              .filter((b): b is string => typeof b === 'string' && b.length > 0),
          ),
        ).sort();

  const chips: Array<{ key: string; label: string; clear: () => void }> = [];
  if (filters.body_type) {
    const label = filters.body_type.split(',').map((type) => t(`bodyType.${type}`, { defaultValue: bodyTypeVi(type) })).join(', ');
    chips.push({ key: 'body', label, clear: () => applyFilters({ ...filters, body_type: undefined }) });
  }
  if (filters.max_price !== undefined) {
    chips.push({ key: 'price', label: t('catalog.priceLe', { v: formatPriceVnd(filters.max_price) }), clear: () => applyFilters({ ...filters, max_price: undefined }) });
  }
  if (filters.seat_count !== undefined) {
    chips.push({ key: 'seats', label: t('catalog.seatsExact', { v: filters.seat_count, defaultValue: `${filters.seat_count} chỗ` }), clear: () => applyFilters({ ...filters, seat_count: undefined }) });
  }
  if (filters.min_range_km !== undefined) {
    chips.push({ key: 'range', label: t('catalog.rangeGe', { v: filters.min_range_km }), clear: () => applyFilters({ ...filters, min_range_km: undefined }) });
  }
  for (const code of filters.features ?? []) {
    const fname = bounds?.features.find((f) => f.code === code)?.name ?? code;
    chips.push({ key: `feature-${code}`, label: fname, clear: () => applyFilters({ ...filters, features: (filters.features ?? []).filter((c) => c !== code) }) });
  }
  if (filters.sort && !['name_asc', 'price_asc'].includes(filters.sort)) {
    const labels: Record<string, string> = {
      availability_first: t('catalog.sortAvailability'),
      price_desc: t('catalog.sortPriceDesc'),
      range_desc: t('catalog.sortRange'),
    };
    chips.push({ key: 'sort', label: labels[filters.sort] ?? t('catalog.sort'), clear: () => applyFilters({ ...filters, sort: 'price_asc' }) });
  }
  const sidebar = (
    <FilterSidebar
      filters={filters}
      bounds={bounds}
      search={search}
      onSearch={changeSearch}
      onChange={applyFilters}
      onClear={clearFilters}
    />
  );

  // Client-side text filter over the loaded canonical list: normalized,
  // diacritic-insensitive model/variant match on spaceless text. Never navigates.
  const norm = (s: string) =>
    s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '');
  const query = norm(search);
  const matchedVehicles = query
    ? vehicles.filter((v) => {
        const hay = norm(`${v.name} ${v.id} ${v.variants.map((x) => `${x.name} ${x.id}`).join(' ')}`);
        return hay.includes(query);
      })
    : vehicles;
  const SEGMENT_ORDER: Record<string, number> = {
    // Trang 1: 6 xe phân khúc từ thấp (MiniCar -> B-SUV)
    minio_green: 1,
    ecvan: 2,
    vf3: 3,
    herio_green: 4,
    vf5: 5,
    nerio_green: 6,
    // Trang 2: 6 xe phân khúc trung -> cao (B-SUV -> E-SUV)
    vf6: 7,
    limo_green: 8,
    vf7: 9,
    vf8: 10,
    vf8_all_new: 11,
    vf9: 12,
    // Dòng xe đặt hàng đặc biệt / sắp ra mắt / cao cấp
    vf2: 13,
    vfe34: 14,
    vf_mpv7: 15,
    vf_wild: 16,
    lac_hong_800s: 17,
    lac_hong_900s: 18,
    lac_hong_900lx: 19,
  };

  const getMinPrice = (v: VehicleSummary) => {
    const prices = v.variants.map((x) => x.price_vnd).filter((p): p is number => typeof p === 'number' && p > 0);
    return prices.length > 0 ? Math.min(...prices) : Number.MAX_SAFE_INTEGER;
  };

  const getMaxPrice = (v: VehicleSummary) => {
    const prices = v.variants.map((x) => x.price_vnd).filter((p): p is number => typeof p === 'number' && p > 0);
    return prices.length > 0 ? Math.max(...prices) : 0;
  };

  const getMaxRange = (v: VehicleSummary) => {
    const ranges = v.variants.map((x) => x.range_km).filter((r): r is number => typeof r === 'number' && r > 0);
    return ranges.length > 0 ? Math.max(...ranges) : 0;
  };

  const baseList = matchedVehicles;

  const visibleVehicles = (() => {
    const sort = filters.sort ?? 'price_asc';
    if (sort === 'availability_first') {
      return [...baseList].sort((a, b) => (SEGMENT_ORDER[a.id] ?? 99) - (SEGMENT_ORDER[b.id] ?? 99));
    }
    if (sort === 'price_asc') {
      return [...baseList].sort((a, b) => {
        const pa = getMinPrice(a);
        const pb = getMinPrice(b);
        if (pa !== pb) return pa - pb;
        return (SEGMENT_ORDER[a.id] ?? 99) - (SEGMENT_ORDER[b.id] ?? 99);
      });
    }
    if (sort === 'price_desc') {
      return [...baseList].sort((a, b) => {
        const pa = getMaxPrice(a);
        const pb = getMaxPrice(b);
        if (pa !== pb) return pb - pa;
        return (SEGMENT_ORDER[a.id] ?? 99) - (SEGMENT_ORDER[b.id] ?? 99);
      });
    }
    if (sort === 'range_desc') {
      return [...baseList].sort((a, b) => {
        const ra = getMaxRange(a);
        const rb = getMaxRange(b);
        if (ra !== rb) return rb - ra;
        return (SEGMENT_ORDER[a.id] ?? 99) - (SEGMENT_ORDER[b.id] ?? 99);
      });
    }
    if (sort === 'name_asc') {
      return [...baseList].sort((a, b) => a.name.localeCompare(b.name, 'vi'));
    }
    return baseList;
  })();
  const pageSize = 6;
  const pageCount = Math.max(1, Math.ceil(visibleVehicles.length / pageSize));
  const pageVehicles = visibleVehicles.slice((catalogPage - 1) * pageSize, catalogPage * pageSize);

  return (
    <div className="inv">
      {/* Cinematic Showroom Header — matching homepage canvas with VF9, VF3, VF Wild in ultra-luxury showroom */}
      <section className="home-cine catalog-cine" ref={heroRef} aria-label={t('catalog.eyebrow')}>
        <motion.img
          src="/cinematic/vinfast-showroom-trio.webp"
          alt="VinFast Luxury Showroom - VF 9, VF 3, VF Wild"
          width={1376}
          height={768}
          className="home-cine__bg catalog-cine__bg"
          fetchPriority="high"
          style={heroMotionOff ? undefined : { scale: heroBgScale, y: heroBgY }}
        />
        <div className="home-cine__ambient catalog-cine__ambient" aria-hidden="true" />
        <div className="home-cine__sweep catalog-cine__sweep" aria-hidden="true" />
        <div className="home-cine__headlight catalog-cine__headlight" aria-hidden="true" />
        <div className="home-cine__shade catalog-cine__shade" aria-hidden="true" />

        {/* Top-Left: Eyebrow + Display Title */}
        <motion.div
          className="home-cine__copy catalog-cine__copy"
          style={heroMotionOff ? undefined : { opacity: heroCopyOpacity }}
        >
          <span className="home-cine__eyebrow">{t('catalog.eyebrow')}</span>
          <h1 className="v-display">
            <RevealText text={`${t('catalog.titleA')} ${t('catalog.titleB')}`} />
          </h1>
        </motion.div>

        {/* Top-Right: Search + Compare Toggle */}
        <div className="catalog-cine__top-actions inv__head-actions">
          <HeroSearch
            value={search}
            onChange={changeSearch}
            onSubmit={(e) => {
              e.preventDefault();
              catalogResultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
            placeholder={t('home.searchPh')}
            ariaLabel={t('catalog.quickSearch', { defaultValue: 'Tìm nhanh dòng xe' })}
          />
        </div>

        {/* Bottom-Left: Subtitle Count + Explore CTA */}
        <motion.div className="home-cine__bottom">

          <div className="home-cine__actions">
            <a href="#catalog-inventory" className="v-btn v-btn--light">
              {t('home.explore')}
              <span className="v-btn__arrow" aria-hidden="true">→</span>
            </a>
          </div>
        </motion.div>

        {/* Bottom-Right: Badges */}
        <motion.div className="home-cine__badges" aria-label={t('home.highlights')}>
          <HeroKpi metric={loading ? '–' : visibleVehicles.length} label={t('home.models')} />
        </motion.div>
      </section>

      <div className="inv__layout" id="catalog-inventory" ref={catalogResultsRef}>
        {/* Left rail */}
        <aside className="inv__sidebar" aria-label={t('catalog.filters')}>
          <div className="inv__sidebar-sticky">{sidebar}</div>
        </aside>

        {/* Inventory */}
        <div className="inv__main">
          <div className="inv__toolbar">
            <QuickTabs filters={filters} bodyTypes={bodyTypes} onChange={applyFilters} />
            

            <label className="inv__sort">
              <span>{t('catalog.sort')}</span>
              <select
                value={filters.sort ?? 'price_asc'}
                onChange={(e) => applyFilters({ ...filters, sort: e.target.value as CatalogFilters['sort'] })}
                aria-label={t('catalog.sort')}
              >
                <option value="price_asc">{t('catalog.sortPriceAsc')}</option>
                <option value="price_desc">{t('catalog.sortPriceDesc')}</option>
                <option value="availability_first">{t('catalog.sortAvailability')}</option>
                <option value="name_asc">{t('catalog.sortName')}</option>
                <option value="range_desc">{t('catalog.sortRange')}</option>
              </select>
            </label>
          </div>
          {chips.length > 0 && (
            <ul className="ffilterbar__chips" aria-label={t('catalog.activeFilters')}>
              {chips.map((c) => (
                <li key={c.key} className="ffilterbar__chip">
                  {c.label}
                  <button type="button" aria-label={t('catalog.removeFilter', { v: c.label })} onClick={c.clear}>×</button>
                </li>
              ))}
            </ul>
          )}
          <button
            type="button"
            className="inv__filterbtn"
            onClick={() => setSheetOpen(true)}
            aria-haspopup="dialog"
          >
            {t('catalog.filterBtn')}
          </button>



          {firstLoad ? (
            <div className="inv__loading">
              <Spinner size={40} label={t('catalog.loading')} />
            </div>
          ) : visibleVehicles.length === 0 ? (
            <EmptyState
              icon="🔍"
              title={t('catalog.empty')}
              description={t('catalog.emptyHint')}
              action={
                <Button variant="secondary" onClick={clearFilters}>
                  {t('catalog.clearFilters')}
                </Button>
              }
            />
          ) : (
            <motion.div
              ref={catalogResultsRef}
              className="inv__grid"
              initial="hidden"
              animate="show"
              variants={staggerParent(0.07, 0.02)}
            >
              {pageVehicles.map((v) => {
                const prices = v.variants.map((x) => x.price_vnd);
                const seats = v.variants.map((x) => x.seat_count);
                const ranges = v.variants.map((x) => x.range_km).filter((r): r is number => r !== null);
                return (
                  <motion.div key={v.id} variants={fadeOnly}>
                    <InventoryItem
                      imageUrl={v.primary_image_url}
                      bodyType={v.body_type ? bodyTypeVi(v.body_type) : null}
                      vehicleId={v.id}
                      name={v.name}
                      lifecycleStatus={v.lifecycle_status}
                      variantCount={v.variants.length}
                      minPrice={prices.length > 0 ? Math.min(...prices) : null}
                      seats={seats.length > 0 ? Math.max(...seats) : null}
                      rangeKm={ranges.length > 0 ? Math.max(...ranges) : null}
                      colors={colorMap[v.id]}
                    />
                  </motion.div>
                );
              })}
            </motion.div>
          )}
          {!firstLoad && !error && pageCount > 1 && (
            <nav className="inv__pagination" aria-label="Phân trang danh sách xe">
              <button type="button" className="v-pillbtn" disabled={catalogPage === 1} onClick={() => setCatalogPage((page) => Math.max(1, page - 1))}>← Trước</button>
              {Array.from({ length: pageCount }, (_, index) => index + 1).map((page) => (
                <button key={page} type="button" className={`v-pillbtn${catalogPage === page ? ' is-active' : ''}`} aria-current={catalogPage === page ? 'page' : undefined} onClick={() => setCatalogPage(page)}>{page}</button>
              ))}
              <button type="button" className="v-pillbtn" disabled={catalogPage === pageCount} onClick={() => setCatalogPage((page) => Math.min(pageCount, page + 1))}>Sau →</button>
            </nav>
          )}
        </div>
      </div>

      {/* Mobile filter sheet */}
      <AnimatePresence>
        {sheetOpen && (
          <motion.div
            className="inv__sheet-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSheetOpen(false)}
          >
            <motion.div
              className="inv__sheet"
              role="dialog"
              aria-modal="true"
              aria-label={t('catalog.filters')}
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', stiffness: 320, damping: 30 }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="inv__sheet-grab" aria-hidden="true" />
              {sidebar}
              <button type="button" className="v-btn inv__sheet-done" onClick={() => setSheetOpen(false)}>
                {t('catalog.seeModels', { n: visibleVehicles.length })}
                <span className="v-btn__arrow" aria-hidden="true">→</span>
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default Catalog;
