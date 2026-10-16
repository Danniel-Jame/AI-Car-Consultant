/**
 * VinFast Car Consultant - Main App
 * Premium automotive shopping experience
 *
 * Layout flow:
 *   TopBar (sticky)
 *   main.shell  →  Routes
 *   AICopilot (portal drawer)
 */

import { BrowserRouter as Router, Routes, Route, Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ScrollToTop } from './components/layout/ScrollToTop';
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { motion, MotionConfig, useReducedMotion, useScroll, useTransform } from 'framer-motion';
import { useAsync } from 'react-use';
import { useAppStore } from './store/useAppStore';
import { initAuth } from './store/authStore';
import { listVehicles } from './api/catalogApi';
import { Button } from './components/ui/Button';
import { Pill } from './components/ui/Pill';
import { Spinner } from './components/ui/Spinner';
import { ShowcaseCard } from './components/vehicle/ShowcaseCard';
import { LegacyStaffRedirect, RequireCustomer, RequireStaff } from './auth/RequireAuth';
import { PublicLayout } from './layouts/PublicLayout';
import { StaffLayout } from './layouts/StaffLayout';
import { HeroCta } from './components/home/HeroCta';
import { HeroSearch } from './components/home/HeroSearch';
import { HeroKpi } from './components/home/HeroKpi';
import { Testimonials, TeamAndBlog, HomeFaq } from './components/home/HomeSections';
import { TestDriveBanner } from './components/layout/TestDriveBanner';
import { SectionRail, type RailSection } from './components/layout/SectionRail';

const homeSections: RailSection[] = [
  { label: 'Trang đầu', selector: '.home-cine' },
  { label: 'Xe nổi bật', selector: '.home-featured' },
  { label: 'Tiện ích', selector: '.home-bento' },
  { label: 'Khách hàng', selector: '.home-testimonials' },
  { label: 'Đội ngũ', selector: '.home-team' },
  { label: 'Tin tức', selector: '.home-blog' },
  { label: 'Lái thử', selector: '.home .v-cta-banner' },
  { label: 'Hỏi đáp', selector: '.home-faq' },
];
import { RevealText } from './components/home/RevealText';
import { NotFound } from './pages/NotFound';
import { usageLabel } from './lib/catalogLabels';
import { fadeUp, prefersSimplifiedMotion, staggerParent } from './lib/motion';
import { useCinematicVideo } from './lib/cinematicVideo';
import { useSectionPager } from './lib/sectionPager';
import { trackPageview } from './lib/monitoring';
import './styles/tokens.css';
import './styles/base.css';
import './styles/v-showroom.css';
import './App.css';
import './styles/motion.css';
import './pages/MercedesAMGDemo.css';

// Route pages are code-split so the first visit downloads only what it needs.
const ProfileConfirmation = lazy(() => import('./pages/ProfileConfirmation').then((m) => ({ default: m.ProfileConfirmation })));
const Catalog = lazy(() => import('./pages/Catalog').then((m) => ({ default: m.Catalog })));
const VehicleDetail = lazy(() => import('./pages/VehicleDetail').then((m) => ({ default: m.VehicleDetail })));
const Compare = lazy(() => import('./pages/Compare').then((m) => ({ default: m.Compare })));
const Recommendations = lazy(() => import('./pages/Recommendations').then((m) => ({ default: m.Recommendations })));
const MyLeads = lazy(() => import('./pages/MyLeads').then((m) => ({ default: m.MyLeads })));
const CustomerAuth = lazy(() => import('./pages/auth/CustomerAuth').then((m) => ({ default: m.CustomerAuth })));
const StaffLogin = lazy(() => import('./pages/staff/StaffLogin').then((m) => ({ default: m.StaffLogin })));
const StaffLeads = lazy(() => import('./pages/staff/StaffLeads').then((m) => ({ default: m.StaffLeads })));
const StaffLeadDetail = lazy(() => import('./pages/staff/StaffLeadDetail').then((m) => ({ default: m.StaffLeadDetail })));
const StaffTeam = lazy(() => import('./pages/staff/StaffTeam').then((m) => ({ default: m.StaffTeam })));
const StaffCustomers = lazy(() => import('./pages/staff/StaffCustomers').then((m) => ({ default: m.StaffCustomers })));
const ConsultantDriveCalendar = lazy(() => import('./pages/consultant/DriveCalendar').then((m) => ({ default: m.ConsultantDriveCalendar })));
const AdminCatalog = lazy(() => import('./pages/admin/AdminCatalog').then((m) => ({ default: m.AdminCatalog })));
const AdminMedia = lazy(() => import('./pages/admin/AdminMedia').then((m) => ({ default: m.AdminMedia })));
const ChatPage = lazy(() => import('./pages/ChatPage').then((m) => ({ default: m.ChatPage })));
const TcoPage = lazy(() => import('./pages/Tco').then((m) => ({ default: m.TcoPage })));
const TestDrive = lazy(() => import('./pages/TestDrive').then((m) => ({ default: m.TestDrive })));
const Contact = lazy(() => import('./pages/Contact').then((m) => ({ default: m.Contact })));
const MercedesAMGDemo = lazy(() => import('./pages/MercedesAMGDemo').then((m) => ({ default: m.MercedesAMGDemo })));

// Chart-heavy staff pages load Recharts in their own chunk, not the public bundle.
const StaffDashboard = lazy(() => import('./pages/staff/StaffHome').then((m) => ({ default: m.StaffDashboard })));
const StaffAnalytics = lazy(() => import('./pages/staff/StaffHome').then((m) => ({ default: m.StaffAnalytics })));
const VehicleTrends = lazy(() => import('./pages/staff/VehicleTrends').then((m) => ({ default: m.VehicleTrends })));
const Onboarding = lazy(() => import('./pages/onboarding/Onboarding').then((m) => ({ default: m.Onboarding })));
function LazyPage({ children }: { children: ReactNode }) {
  return <Suspense fallback={<Spinner />}>{children}</Suspense>;
}

initAuth();

// === Home Page — Premium Landing ============================================

const Home = () => {
  const { t } = useTranslation();
  const toggleAiDrawer = useAppStore((s) => s.toggleAiDrawer);
  const customerProfile = useAppStore((s) => s.customerProfile);
  const navigate = useNavigate();
  const featured = useAsync(async () => {
    const catalog = await listVehicles({ page_size: 100, include_inactive: true });
    const items = catalog.items.filter((vehicle) => vehicle.id !== 'vinbus');
    return { ...catalog, items, total: items.length };
  }, []);
  const [query, setQuery] = useState('');

  const hasProfile =
    customerProfile.budgetMaxVND || customerProfile.passengerCount;

  const vehicles = featured.value?.items ?? [];

  // User requirement: Featured vehicles explicitly showcases VF 3, VF 9, and VF Wild
  const featuredVehicles = useMemo(() => {
    const targetIds = ['vf3', 'vf9', 'vf_wild'];
    const map = new Map(vehicles.map((v) => [v.id, v]));
    const picked = targetIds.map((id) => map.get(id)).filter((v): v is (typeof vehicles)[0] => Boolean(v));
    if (picked.length === 3) return picked;
    const remaining = vehicles.filter((v) => !picked.some((p) => p.id === v.id));
    return [...picked, ...remaining].slice(0, 3);
  }, [vehicles]);

  function searchModel(e: React.FormEvent) {
    e.preventDefault();
    const q = query.trim().toLowerCase().replace(/\s+/g, '');
    if (!q) return;
    const hit = vehicles.find(
      (v) =>
        v.id.toLowerCase().replace(/_/g, '') === q ||
        v.name.toLowerCase().replace(/\s+/g, '') === q ||
        v.name.toLowerCase().replace(/\s+/g, '').includes(q),
    );
    navigate(hit ? `/vehicles/${hit.id}` : '/catalog');
  }

  // Cinematic hero scroll response (§6): subtle scale/settle tied to
  // scroll 0→30%. Disabled for reduced-motion and simplified (mobile).
  const heroRef = useRef<HTMLElement>(null);
  const homeRef = useRef<HTMLDivElement>(null);
  useSectionPager(homeRef);
  const reduceMotion = useReducedMotion();
  const [simplified] = useState(() => prefersSimplifiedMotion());
  const { scrollYProgress } = useScroll({ target: heroRef, offset: ['start start', 'end start'] });
  const heroBgScale = useTransform(scrollYProgress, [0, 0.3], [1, 1.03]);
  const heroBgY = useTransform(scrollYProgress, [0, 0.3], [0, -24]);
  const heroCopyOpacity = useTransform(scrollYProgress, [0, 0.3], [1, 0.25]);
  const heroMotionOff = reduceMotion || simplified;
  const heroVideoRef = useCinematicVideo();

  return (
    <motion.div
      ref={homeRef}
      className="home"
      variants={staggerParent(0.08, 0.05)}
      initial="hidden"
      animate="show"
    >
      <SectionRail sections={homeSections} />
      {/* Cinematic hero — VF9 reveal from shadow (§§5–6, 28–30).
          Higgsfield clip plays once and holds its lit final frame. */}
      <section className="home-cine" ref={heroRef} aria-label={t('home.heroSubA')}>
        <motion.video
          ref={heroVideoRef}
          src="/videos/vf9-black-reveal.mp4"
          poster="/cinematic/vf9-reveal-1-darkness.webp"
          aria-label="VinFast VF 9"
          width={1280}
          height={720}
          className="home-cine__bg home-cine__bg--video"
          muted
          playsInline
          preload="auto"
          style={heroMotionOff ? undefined : { scale: heroBgScale, y: heroBgY }}
        />
        <div className="home-cine__ambient" aria-hidden="true" />
        <div className="home-cine__shade" aria-hidden="true" />
        <motion.div
          className="home-cine__copy"
          style={heroMotionOff ? undefined : { opacity: heroCopyOpacity }}
        >
          <h1 className="v-display">
            <RevealText text={`${t('home.titleA')} ${t('home.titleB')}`} />
          </h1>
        </motion.div>
        <HeroSearch
          value={query}
          onChange={setQuery}
          onSubmit={searchModel}
          placeholder={t('home.searchPh')}
          ariaLabel={t('home.searchLabel')}
        />
        <motion.div className="home-cine__bottom">
          <p className="home-cine__sub">{t('home.heroSubA')}<br />{t('home.heroSubB')}</p>
          <div className="home-cine__actions">
            <HeroCta to="/catalog" label={t('home.explore')} light />
          </div>
        </motion.div>
        <motion.div className="home-cine__badges" aria-label={t('home.highlights')}>
          <HeroKpi metric={featured.value?.total ?? '–'} label={t('home.models')} />
        </motion.div>
      </section>

      {/* Featured Vehicles — live backend catalog */}
      <motion.section className="home-featured" variants={fadeUp} initial="hidden" whileInView="show" viewport={{ once: false, amount: 0.15 }}>
        <header className="home-featured__head">
          <div>
            <span className="v-eyebrow">{t('home.featuredEyebrow')}</span>
            <h2 className="v-h2"><RevealText text={t('home.featuredA')} /><br /><RevealText text={t('home.featuredB')} /></h2>
          </div>

        </header>
        {featured.loading ? (
          <Spinner label={t('home.loadingFeatured')} />
        ) : (
          <motion.div
            className="home-featured__grid"
            variants={staggerParent(0.08, 0.05)}
            initial="hidden"
            whileInView="show"
            viewport={{ once: false, amount: 0.15 }}
          >
            {featuredVehicles.map((v) => {
              const prices = v.variants.map((x) => x.price_vnd);
              const ranges = v.variants.map((x) => x.range_km).filter((r): r is number => r !== null);
              return (
                <motion.div key={v.id} variants={fadeUp}>
                  <ShowcaseCard
                    vehicleId={v.id}
                    name={v.name}
                    variantCount={v.variants.length}
                    minPrice={Math.min(...prices)}
                    rangeKm={ranges.length > 0 ? Math.max(...ranges) : null}
                  />
                </motion.div>
              );
            })}
          </motion.div>
        )}
      </motion.section>

      {/* Bento: P-088 strengths */}
      <motion.section className="home-bento" variants={fadeUp} initial="hidden" whileInView="show" viewport={{ once: false, amount: 0.15 }} aria-label={t('home.whyEyebrow')}>
        <div className="home-bento__intro">
          <span className="v-eyebrow">{t('home.whyEyebrow')}</span>
          <h2 className="v-h2"><RevealText text={t('home.whyA')} /><br /><RevealText text={t('home.whyB')} /></h2>
          <div className="home-bento__bottom">
            <p>{t('home.whySubA')}<br />{t('home.whySubB')}</p>
            <button type="button" className="v-btn" onClick={() => toggleAiDrawer(true)}>
              {t('home.aiTogether')} <span className="v-btn__arrow" aria-hidden="true">→</span>
            </button>
          </div>
        </div>
        <div className="home-bento__grid">
          <Link to="/recommendations" className="home-bento__tile home-bento__tile--tall">
            <img src="/images/bento/bento-ai-cockpit.webp" alt="AI tư vấn cá nhân hóa VinFast" loading="lazy" decoding="async" width={1376} height={768} />
            <span className="home-bento__shade" aria-hidden="true" />
            <span className="home-bento__text">
              <strong>{t('home.tileAi')}</strong>
            </span>
          </Link>
          <Link to="/compare" className="home-bento__tile">
            <img src="/images/bento/bento-compare-lineup.webp" alt="So sánh dòng xe VinFast" loading="lazy" decoding="async" width={1376} height={768} />
            <span className="home-bento__shade" aria-hidden="true" />
            <span className="home-bento__text">
              <strong>{t('home.tileCompare')}</strong>
            </span>
          </Link>
          <Link to="/tco" className="home-bento__tile">
            <img src="/images/bento/bento-tco-smart.webp" alt="Tính chi phí sở hữu và sạc xe VinFast" loading="lazy" decoding="async" width={1376} height={768} />
            <span className="home-bento__shade" aria-hidden="true" />
            <span className="home-bento__text">
              <strong>{t('home.tileTco')}</strong>
            </span>
          </Link>
          <Link to="/catalog" className="home-bento__tile">
            <img src="/images/bento/bento-tech-specs.webp" alt="Thông tin kỹ thuật nền tảng VinFast" loading="lazy" decoding="async" width={1376} height={768} />
            <span className="home-bento__shade" aria-hidden="true" />
            <span className="home-bento__text">
              <strong>{t('home.tileSpecs')}</strong>
            </span>
          </Link>
          <button type="button" className="home-bento__tile" onClick={() => toggleAiDrawer(true)}>
            <img src="/images/bento/bento-advisor-head.webp" alt="Kết nối chuyên viên tư vấn VinFast" loading="lazy" decoding="async" width={1376} height={768} />
            <span className="home-bento__shade" aria-hidden="true" />
            <span className="home-bento__text">
              <strong>{t('home.tileConnect')}</strong>
            </span>
          </button>
        </div>
      </motion.section>

      <Testimonials />
      <TeamAndBlog />
      <TestDriveBanner videoUrl="/videos/vf9-white-turntable.mp4" />
      <HomeFaq />

      {/* Quick profile */}
      {hasProfile && (
        <motion.section className="home-quick" variants={fadeUp}>
          <header>
            <h2>{t('home.myProfile')}</h2>
            <Link to="/profile">
              <Button variant="secondary" size="sm">
                {t('home.seeDetail')}
              </Button>
            </Link>
          </header>
          <div className="home-quick__chips">
            {customerProfile.budgetMaxVND && (
              <Pill variant="blue" icon={<span>💰</span>}>
                {t('home.budgetUpTo', { v: (customerProfile.budgetMaxVND / 1_000_000).toFixed(0) })}
              </Pill>
            )}
            {customerProfile.passengerCount && (
              <Pill variant="purple" icon={<span>👥</span>}>
                {t('home.seats', { v: customerProfile.passengerCount })}
              </Pill>
            )}
            {customerProfile.usageModes.length > 0 && (
              <Pill variant="neutral" icon={<span>🚗</span>}>
                {customerProfile.usageModes.map(usageLabel).join(', ')}
              </Pill>
            )}
          </div>
        </motion.section>
      )}
    </motion.div>
  );
};

// === Root App ==============================================================

// Fires a pageview (and vehicle/compare events) on every route change.
function PageviewTracker() {
  const location = useLocation();
  useEffect(() => {
    trackPageview(location.pathname);
  }, [location.pathname]);
  return null;
}

function App() {
  return (
    <MotionConfig reducedMotion="user">
    <Router>
      <ScrollToTop />
      <PageviewTracker />
      <Routes>
        {/* First-run needs-profile setup: full screen, outside the site chrome. */}
        <Route element={<RequireCustomer />}>
          <Route path="/onboarding" element={<LazyPage><Onboarding /></LazyPage>} />
        </Route>

        {/* Public + customer */}
        <Route element={<PublicLayout />}>
          <Route path="/" element={<Home />} />
          <Route path="/catalog" element={<LazyPage><Catalog /></LazyPage>} />
          <Route path="/vehicles/:vehicleId" element={<LazyPage><VehicleDetail /></LazyPage>} />
          <Route path="/compare" element={<LazyPage><Compare /></LazyPage>} />
          <Route path="/tco" element={<LazyPage><TcoPage /></LazyPage>} />
          <Route path="/test-drive" element={<LazyPage><TestDrive /></LazyPage>} />
          <Route path="/contact" element={<LazyPage><Contact /></LazyPage>} />
          <Route path="/mercedes-amg" element={<LazyPage><MercedesAMGDemo /></LazyPage>} />
          <Route path="/login" element={<LazyPage><CustomerAuth /></LazyPage>} />
          <Route path="/register" element={<LazyPage><CustomerAuth /></LazyPage>} />
          <Route path="/chat" element={<LazyPage><ChatPage /></LazyPage>} />
          <Route element={<RequireCustomer />}>
            <Route path="/profile" element={<LazyPage><ProfileConfirmation /></LazyPage>} />
            <Route path="/recommendations" element={<LazyPage><Recommendations /></LazyPage>} />
            <Route path="/my-leads" element={<LazyPage><MyLeads /></LazyPage>} />
          </Route>
          <Route path="*" element={<NotFound />} />
        </Route>

        {/* Staff portal: one shell for every staff account, features unlocked by role */}
        <Route path="/staff/login" element={<LazyPage><StaffLogin /></LazyPage>} />
        <Route element={<RequireStaff />}>
          <Route element={<StaffLayout />}>
            <Route path="/staff" element={<LazyPage><StaffDashboard /></LazyPage>} />
            <Route path="/staff/leads" element={<LazyPage><StaffLeads /></LazyPage>} />
            <Route path="/staff/leads/:leadId" element={<LazyPage><StaffLeadDetail /></LazyPage>} />
            <Route path="/staff/test-drives" element={<LazyPage><ConsultantDriveCalendar /></LazyPage>} />
            <Route path="/staff/analytics" element={<LazyPage><StaffAnalytics /></LazyPage>} />
            {/* The pipeline is now the Kanban view of the lead page. */}
            <Route path="/staff/pipeline" element={<Navigate to="/staff/leads?view=kanban" replace />} />
            {/* Admin-only tools (hidden from the consultant menu; direct URLs get a no-permission notice). */}
            <Route element={<RequireStaff roles={['admin']} />}>
              <Route path="/staff/trends" element={<LazyPage><VehicleTrends /></LazyPage>} />
              <Route path="/staff/team" element={<LazyPage><StaffTeam /></LazyPage>} />
              <Route path="/staff/team/:showroomId" element={<LazyPage><StaffTeam /></LazyPage>} />
              <Route path="/staff/customers" element={<LazyPage><StaffCustomers /></LazyPage>} />
              <Route path="/staff/catalog" element={<LazyPage><AdminCatalog /></LazyPage>} />
              <Route path="/staff/media" element={<LazyPage><AdminMedia /></LazyPage>} />
            </Route>
          </Route>
        </Route>
        {/* Old portal bookmarks */}
        <Route path="/consultant/*" element={<LegacyStaffRedirect to="/staff" />} />
        <Route path="/consultant" element={<LegacyStaffRedirect to="/staff" />} />
        <Route path="/admin/*" element={<LegacyStaffRedirect to="/staff" />} />
        <Route path="/admin" element={<LegacyStaffRedirect to="/staff" />} />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Router>
    </MotionConfig>
  );
}

export default App;
