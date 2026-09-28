/**
 * VinFast Car Consultant - Main App
 * Premium automotive shopping experience
 *
 * Layout flow:
 *   TopBar (sticky)
 *   main.shell  →  Routes
 *   AICopilot (portal drawer)
 */

import { BrowserRouter as Router, Routes, Route, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useAppStore } from './store/useAppStore';
import { TopBar } from './components/layout/TopBar';
import { Button } from './components/ui/Button';
import { Card } from './components/ui/Card';
import { Pill } from './components/ui/Pill';
import { AICopilot } from './components/AICopilot';
import { ProfileConfirmation } from './pages/ProfileConfirmation';
import { Catalog } from './pages/Catalog';
import { Compare } from './pages/Compare';
import { Consultant } from './pages/Consultant';
import { TcoPage } from './pages/Tco';
import { fadeUp, staggerParent } from './lib/motion';
import './styles/tokens.css';
import './styles/base.css';
import './App.css';

// === Home Page — Premium Landing ============================================

const Home = () => {
  const toggleAiDrawer = useAppStore((s) => s.toggleAiDrawer);
  const customerProfile = useAppStore((s) => s.customerProfile);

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
          <span className="home-hero__eyebrow">VinFast Electric</span>
          <h1 className="home-hero__title">
            Tìm chiếc xe điện
            <br />
            <span className="home-hero__title-grad">hoàn hảo cho bạn</span>
          </h1>
          <p className="home-hero__sub">
            Công nghệ AI thông minh giúp bạn khám phá, so sánh và lựa chọn xe
            VinFast phù hợp với nhu cầu và ngân sách của gia đình.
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
              Nhờ AI tư vấn
            </Button>
          </div>
        </motion.div>

        <motion.div className="home-hero__visual" variants={fadeUp}>
          <div className="home-hero__stage">
            <motion.div
              className="home-hero__car"
              animate={{ y: [0, -8, 0] }}
              transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }}
            >
              <span>VF</span>
            </motion.div>
            <div className="home-hero__floor" />
          </div>
        </motion.div>
      </section>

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

// === App shell =============================================================

const AppShell = ({ children }: { children: React.ReactNode }) => {
  return (
    <div className="app">
      <TopBar />
      <main className="shell">{children}</main>
      <AICopilot />
    </div>
  );
};

// === Root App ==============================================================

function App() {
  return (
    <Router>
      <AppShell>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/catalog" element={<Catalog />} />
          <Route path="/compare" element={<Compare />} />
          <Route path="/profile" element={<ProfileConfirmation />} />
          <Route path="/consultant" element={<Consultant />} />
          <Route path="/tco" element={<TcoPage />} />
        </Routes>
      </AppShell>
    </Router>
  );
}

export default App;
