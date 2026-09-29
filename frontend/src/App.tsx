/**
 * VinFast Car Consultant - Main App
 * Premium automotive shopping experience
 *
 * Layout flow:
 *   TopBar (sticky)
 *   main.shell  →  Routes
 *   AICopilot (portal drawer)
 */

import { BrowserRouter as Router, Routes, Route, Link, Navigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useAsync } from 'react-use';
import { useAppStore } from './store/useAppStore';
import { initAuth } from './store/authStore';
import { listVehicles } from './api/catalogApi';
import { formatVND } from './lib/media';
import { Button } from './components/ui/Button';
import { Card } from './components/ui/Card';
import { Pill } from './components/ui/Pill';
import { Spinner } from './components/ui/Spinner';
import { VehicleCard } from './components/features/VehicleCard';
import { VehicleImage } from './components/vehicle/VehicleImage';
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
import './App.css';

initAuth();

// === Home Page — Premium Landing ============================================

const Home = () => {
  const toggleAiDrawer = useAppStore((s) => s.toggleAiDrawer);
  const customerProfile = useAppStore((s) => s.customerProfile);
  // NOTE: no `sort` param — backend price_asc/price_desc sorts 500
  // (SELECT DISTINCT + ORDER BY aggregate); reported as backend P1.
  const featured = useAsync(() => listVehicles({ page_size: 6 }), []);

  const hasProfile =
    customerProfile.budgetMaxVND || customerProfile.passengerCount;

  return (
    <motion.div
      className="home"
      variants={staggerParent(0.08, 0.05)}
      initial="hidden"
      animate="show"
    >
      {/* Hero */}
      <section className="home-hero">
        <motion.div className="home-hero__copy" variants={fadeUp}>
          <span className="home-hero__eyebrow">VinFast · AI Digital Showroom</span>
          <h1 className="home-hero__title">
            Tìm chiếc VinFast
            <br />
            <span className="home-hero__title-grad">phù hợp với bạn</span>
          </h1>
          <p className="home-hero__sub">
            Trợ lý AI hiểu nhu cầu, ngân sách và thói quen di chuyển của bạn —
            rồi gợi ý 1–3 dòng xe đáng cân nhắc nhất.
          </p>
          <div className="home-hero__actions">
            <Link to="/catalog">
              <Button variant="primary" size="lg" trailingIcon={<span>→</span>}>
                Khám phá xe
              </Button>
            </Link>
            <Button
              variant="ai"
              size="lg"
              onClick={() => toggleAiDrawer(true)}
              leadingIcon={<span>✦</span>}
            >
              Tư vấn cùng AI
            </Button>
            <Link to="/catalog">
              <Button variant="secondary" size="lg">
                Đặt lịch lái thử
              </Button>
            </Link>
          </div>
        </motion.div>

        <motion.div className="home-hero__visual" variants={fadeUp}>
          <div className="home-hero__stage">
            <VehicleImage vehicleId="vf8_all_new" name="VinFast VF 8 Thế Hệ Mới" className="home-hero__photo" />
            <div className="home-hero__floor" />
          </div>
        </motion.div>
      </section>

      {/* Quick discovery → catalog filters */}
      <motion.section className="home-discover" variants={fadeUp} aria-label="Tìm nhanh theo nhu cầu">
        <h2>Bắt đầu từ nhu cầu của bạn</h2>
        <div className="home-discover__grid">
          {[
            { icon: '💰', label: 'Dưới 700 triệu', to: '/catalog?max_price=700000000' },
            { icon: '👥', label: 'Xe 7 chỗ', to: '/catalog?min_seats=7' },
            { icon: '🛣️', label: 'Đi xa 500 km+', to: '/catalog?min_range_km=500' },
            { icon: '⚡', label: 'Đầy đủ phân khúc', to: '/catalog' },
          ].map((d) => (
            <Link key={d.label} to={d.to} className="home-discover__card">
              <span aria-hidden="true" className="home-discover__icon">{d.icon}</span>
              <span>{d.label}</span>
            </Link>
          ))}
        </div>
      </motion.section>

      {/* Featured Vehicles — live backend catalog */}
      <motion.section className="home-featured" variants={fadeUp}>
        <header className="home-featured__head">
          <h2>Các dòng xe nổi bật</h2>
          <Link to="/catalog">
            <Button variant="secondary" size="sm">
              Xem tất cả →
            </Button>
          </Link>
        </header>
        {featured.loading ? (
          <Spinner label="Đang tải xe nổi bật…" />
        ) : (
          <div className="home-featured__grid">
            {(featured.value?.items ?? []).slice(0, 3).map((v) => {
              const prices = v.variants.map((x) => x.price_vnd);
              const ranges = v.variants.map((x) => x.range_km).filter((r): r is number => r !== null);
              return (
                <Link key={v.id} to={`/vehicles/${v.id}`} className="home-featured__link">
                  <VehicleCard
                    vehicle={{
                      id: v.id,
                      name: v.name,
                      minPrice: Math.min(...prices),
                      maxPrice: Math.max(...prices),
                      seatCount: Math.max(...v.variants.map((x) => x.seat_count)),
                      rangeKm: ranges.length > 0 ? Math.max(...ranges) : undefined,
                      variantCount: v.variants.length,
                    }}
                    formatPrice={formatVND}
                  />
                </Link>
              );
            })}
          </div>
        )}
      </motion.section>

      {/* Features */}
      <motion.section className="home-features" variants={fadeUp}>
        {[
          {
            icon: '💡',
            tone: 'blue' as const,
            title: 'AI Thông minh',
            desc: 'Hỏi đáp tự nhiên, hiểu nhu cầu và gợi ý xe phù hợp nhất',
          },
          {
            icon: '⚖️',
            tone: 'green' as const,
            title: 'So sánh chi tiết',
            desc: 'Xem side-by-side thông số kỹ thuật, giá cả và tính năng',
          },
          {
            icon: '👥',
            tone: 'purple' as const,
            title: 'Tư vấn 1-1',
            desc: 'Kết nối trực tiếp với đội ngũ tư vấn VinFast',
          },
        ].map((f) => (
          <Card key={f.title} variant="elevated" padding="lg" className="home-feature">
            <div className={`home-feature__icon home-feature__icon--${f.tone}`}>
              <span>{f.icon}</span>
            </div>
            <h3>{f.title}</h3>
            <p>{f.desc}</p>
          </Card>
        ))}
      </motion.section>

      {/* AI consultant story */}
      <motion.section className="home-story" variants={fadeUp} aria-label="Tư vấn AI hoạt động thế nào">
        <h2>Tư vấn cùng AI, chỉ 5 bước</h2>
        <ol className="home-story__steps">
          {[
            ['1', 'Chia sẻ nhu cầu', 'Ngân sách, số chỗ, quãng đường mỗi ngày'],
            ['2', 'AI hiểu hồ sơ', 'Hồ sơ được lưu và dùng xuyên suốt'],
            ['3', 'Nhận 1–3 đề xuất', 'Xếp hạng bởi engine tư vấn'],
            ['4', 'So sánh & TCO', 'Thông số grounded, chi phí ước tính'],
            ['5', 'Gặp tư vấn viên', 'Chốt lead, duyệt và lái thử'],
          ].map(([n, title, desc]) => (
            <li key={n} className="home-story__step">
              <span className="home-story__num" aria-hidden="true">{n}</span>
              <div>
                <strong>{title}</strong>
                <p>{desc}</p>
              </div>
            </li>
          ))}
        </ol>
        <div className="home-story__cta">
          <Button variant="ai" size="lg" onClick={() => toggleAiDrawer(true)} leadingIcon={<span>✦</span>}>
            Bắt đầu trò chuyện
          </Button>
          <Link to="/catalog">
            <Button variant="secondary" size="lg">Đặt lịch lái thử</Button>
          </Link>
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
  );
}

export default App;
