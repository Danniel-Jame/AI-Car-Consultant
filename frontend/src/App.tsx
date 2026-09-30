/**
 * VinFast Car Consultant - Main App
 * Premium automotive shopping experience
 *
 * Layout flow:
 *   TopBar (sticky)
 *   main.shell  →  Routes
 *   AICopilot (portal drawer)
 */

import { BrowserRouter as Router, Routes, Route, Link, Navigate, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { motion, MotionConfig } from 'framer-motion';
import { useAsync } from 'react-use';
import { useAppStore } from './store/useAppStore';
import { initAuth } from './store/authStore';
import { listVehicles } from './api/catalogApi';
import { Button } from './components/ui/Button';
import { Pill } from './components/ui/Pill';
import { Spinner } from './components/ui/Spinner';
import { ShowcaseCard } from './components/vehicle/ShowcaseCard';
import { RequireConsultant, RequireCustomer } from './auth/RequireAuth';
import { PublicLayout } from './layouts/PublicLayout';
import { ConsultantLayout } from './layouts/ConsultantLayout';
import { ProfileConfirmation } from './pages/ProfileConfirmation';
import { Catalog } from './pages/Catalog';
import { VehicleDetail } from './pages/VehicleDetail';
import { Compare } from './pages/Compare';
import { Recommendations } from './pages/Recommendations';
import { MyLeads } from './pages/MyLeads';
import { Login } from './pages/Login';
import { Register } from './pages/Register';
import { ConsultantLogin } from './pages/ConsultantLogin';
import { ConsultantDashboard } from './pages/consultant/Dashboard';
import { ConsultantLeads } from './pages/consultant/Leads';
import { ConsultantLeadDetail } from './pages/consultant/LeadDetail';
import { ConsultantAnalytics } from './pages/consultant/Analytics';
import { TcoPage } from './pages/Tco';
import { fadeUp, staggerParent } from './lib/motion';
import './styles/tokens.css';
import './styles/base.css';
import './styles/v-showroom.css';
import './App.css';

initAuth();

// === Home Page — Premium Landing ============================================

const Home = () => {
  const toggleAiDrawer = useAppStore((s) => s.toggleAiDrawer);
  const customerProfile = useAppStore((s) => s.customerProfile);
  const navigate = useNavigate();
  const featured = useAsync(() => listVehicles({ page_size: 20 }), []);
  const [query, setQuery] = useState('');

  const hasProfile =
    customerProfile.budgetMaxVND || customerProfile.passengerCount;

  const vehicles = featured.value?.items ?? [];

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

  return (
    <motion.div
      className="home"
      variants={staggerParent(0.08, 0.05)}
      initial="hidden"
      animate="show"
    >
      {/* Cinematic hero */}
      <section className="home-cine">
        <img
          src="/vehicles/vf9.webp"
          alt="VinFast VF 9"
          width={2544}
          height={1500}
          className="home-cine__bg"
          fetchPriority="high"
        />
        <div className="home-cine__shade" aria-hidden="true" />
        <motion.div className="home-cine__copy" variants={fadeUp}>
          <h1 className="v-display">
            Tìm chiếc VinFast
            <br />
            phù hợp với bạn.
          </h1>
        </motion.div>
        <motion.form className="home-search" variants={fadeUp} onSubmit={searchModel} role="search">
          <input type="search" name="model" value={query} onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm mẫu xe…" aria-label="Tìm mẫu xe theo tên" autoComplete="off" />
          <button type="submit" aria-label="Tìm mẫu xe">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
              <circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 5 5" />
            </svg>
          </button>
        </motion.form>
        <motion.div className="home-cine__bottom" variants={fadeUp}>
          <p className="home-cine__sub">Khám phá xe điện VinFast.<br />Chọn cùng trợ lý AI của bạn.</p>
          <div className="home-cine__actions">
            <Link to="/catalog" className="v-btn v-btn--light">
              Khám phá xe
              <span className="v-btn__arrow" aria-hidden="true">→</span>
            </Link>
          </div>
        </motion.div>
        <motion.div className="home-cine__badges" variants={fadeUp} aria-label="Điểm nổi bật">
          <div className="home-cine__badge">
            <strong className="tnum">{featured.value?.total ?? '–'}</strong>
            <span>Mẫu xe điện</span>
          </div>
          <div className="home-cine__badge">
            <strong>AI</strong>
            <span>Tư vấn cá nhân hóa</span>
          </div>
        </motion.div>
      </section>

      {/* Featured Vehicles — live backend catalog */}
      <motion.section className="home-featured" variants={fadeUp}>
        <header className="home-featured__head">
          <div>
            <span className="v-eyebrow">Xe nổi bật</span>
            <h2 className="v-h2">Dấu ấn riêng.<br />Chuyển động mới.</h2>
          </div>
          <div className="home-featured__aside">
          <Link to="/catalog" className="v-btn">
            Xem tất cả
            <span className="v-btn__arrow" aria-hidden="true">→</span>
          </Link>
          <p>Khám phá các mẫu xe điện VinFast cho hành trình của bạn.</p>
          </div>
        </header>
        {featured.loading ? (
          <Spinner label="Đang tải xe nổi bật…" />
        ) : (
          <div className="home-featured__grid">
            {vehicles.slice(0, 3).map((v) => {
              const prices = v.variants.map((x) => x.price_vnd);
              const ranges = v.variants.map((x) => x.range_km).filter((r): r is number => r !== null);
              return (
                <ShowcaseCard
                  key={v.id}
                  vehicleId={v.id}
                  name={v.name}
                  variantCount={v.variants.length}
                  minPrice={Math.min(...prices)}
                  rangeKm={ranges.length > 0 ? Math.max(...ranges) : null}
                />
              );
            })}
          </div>
        )}
      </motion.section>

      {/* Bento: P-088 strengths */}
      <motion.section className="home-bento" variants={fadeUp} aria-label="Vì sao V Showroom">
        <div className="home-bento__intro">
          <span className="v-eyebrow">Vì sao V Showroom</span>
          <h2 className="v-h2">Hiểu chiếc xe.<br />Hiểu điều bạn cần.</h2>
          <div className="home-bento__bottom">
            <p>Từ lựa chọn đầu tiên<br />đến hành trình sở hữu.</p>
            <button type="button" className="v-btn" onClick={() => toggleAiDrawer(true)}>
              Tư vấn cùng AI <span className="v-btn__arrow" aria-hidden="true">→</span>
            </button>
          </div>
        </div>
        <div className="home-bento__grid">
          <Link to="/recommendations" className="home-bento__tile home-bento__tile--tall">
            <img src="/vehicles/vf9.webp" alt="" aria-hidden="true" loading="lazy" />
            <span className="home-bento__shade" aria-hidden="true" />
            <span className="home-bento__text">
              <strong>AI tư vấn cá nhân hóa</strong>
            </span>
          </Link>
          <Link to="/compare" className="home-bento__tile">
            <img src="/vehicles/vf7.webp" alt="" loading="lazy" width={2544} height={1500} />
            <span className="home-bento__shade" aria-hidden="true" />
            <span className="home-bento__text">
              <strong>So sánh xe</strong>
            </span>
          </Link>
          <Link to="/tco" className="home-bento__tile">
            <span className="home-bento__brand" aria-hidden="true">V</span>
            <span className="home-bento__text">
              <strong>Tính chi phí sở hữu</strong>
            </span>
          </Link>
          <Link to="/catalog" className="home-bento__tile">
            <img src="/vehicles/vf3.webp" alt="" aria-hidden="true" loading="lazy" />
            <span className="home-bento__shade" aria-hidden="true" />
            <span className="home-bento__text">
              <strong>Thông tin kỹ thuật</strong>
            </span>
          </Link>
          <button type="button" className="home-bento__tile" onClick={() => toggleAiDrawer(true)}>
            <img src="/vehicles/vf6.webp" alt="" loading="lazy" width={2544} height={1500} />
            <span className="home-bento__shade" aria-hidden="true" />
            <span className="home-bento__text">
              <strong>Kết nối tư vấn viên</strong>
            </span>
          </button>
        </div>
      </motion.section>

      {/* Cinematic CTA */}
      <motion.section
        className="v-cta-banner"
        variants={fadeUp}
        aria-label="Đặt lịch lái thử"
      >
        <img src="/vehicles/vf8.webp" alt="" aria-hidden="true" className="v-cta-banner__bg" loading="lazy" />
        <span className="v-cta-banner__shade" aria-hidden="true" />
        <h2 className="v-h2" style={{ color: '#fff' }}>
          Sẵn sàng trải nghiệm
          <br />
          chiếc xe phù hợp với bạn?
        </h2>
        <p className="v-lede" style={{ color: 'rgba(255,255,255,0.8)', textAlign: 'center', margin: '0 auto' }}>
          Đặt lịch lái thử hoặc trò chuyện với AI ngay hôm nay.
        </p>
        <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
          <Link to="/catalog" className="v-btn v-btn--light">
            Đặt lịch lái thử
            <span className="v-btn__arrow" aria-hidden="true">→</span>
          </Link>
          <button type="button" className="v-btn" onClick={() => toggleAiDrawer(true)}>
            Tư vấn cùng AI
            <span className="v-btn__arrow" aria-hidden="true">✦</span>
          </button>
        </div>
      </motion.section>

      {/* Quick profile */}
      {hasProfile && (
        <motion.section className="home-quick" variants={fadeUp}>
          <header>
            <h2>Hồ sơ của bạn</h2>
            <Link to="/profile">
              <Button variant="secondary" size="sm">
                Xem chi tiết →
              </Button>
            </Link>
          </header>
          <div className="home-quick__chips">
            {customerProfile.budgetMaxVND && (
              <Pill variant="blue" icon={<span>💰</span>}>
                Tối đa {(customerProfile.budgetMaxVND / 1_000_000).toFixed(0)} triệu
              </Pill>
            )}
            {customerProfile.passengerCount && (
              <Pill variant="purple" icon={<span>👥</span>}>
                {customerProfile.passengerCount} chỗ
              </Pill>
            )}
            {customerProfile.usageModes.length > 0 && (
              <Pill variant="neutral" icon={<span>🚗</span>}>
                {customerProfile.usageModes.join(', ')}
              </Pill>
            )}
          </div>
        </motion.section>
      )}
    </motion.div>
  );
};

// === Root App ==============================================================

function App() {
  return (
    <MotionConfig reducedMotion="user">
    <Router>
      <Routes>
        {/* Public + customer */}
        <Route element={<PublicLayout />}>
          <Route path="/" element={<Home />} />
          <Route path="/catalog" element={<Catalog />} />
          <Route path="/vehicles/:vehicleId" element={<VehicleDetail />} />
          <Route path="/compare" element={<Compare />} />
          <Route path="/tco" element={<TcoPage />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/consultant/login" element={<ConsultantLogin />} />
          <Route element={<RequireCustomer />}>
            <Route path="/profile" element={<ProfileConfirmation />} />
            <Route path="/recommendations" element={<Recommendations />} />
            <Route path="/my-leads" element={<MyLeads />} />
          </Route>
        </Route>

        {/* Consultant CRM */}
        <Route element={<RequireConsultant />}>
          <Route element={<ConsultantLayout />}>
            <Route path="/consultant" element={<ConsultantDashboard />} />
            <Route path="/consultant/leads" element={<ConsultantLeads />} />
            <Route path="/consultant/leads/:leadId" element={<ConsultantLeadDetail />} />
            <Route path="/consultant/analytics" element={<ConsultantAnalytics />} />
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Router>
    </MotionConfig>
  );
}

export default App;
