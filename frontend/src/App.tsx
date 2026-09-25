/**
 * VinFast Car Consultant - Main App
 * Premium automotive shopping experience
 */

import { BrowserRouter as Router, Routes, Route, Link } from 'react-router-dom';
import './index.css';
import './components/AICopilot.css';
import './components/HandoffModal.css';
import './components/ProfileCard.css';
import './pages/Catalog.css';
import './pages/Compare.css';
import './pages/Consultant.css';
import './pages/ProfileConfirmation.css';
import { AICopilot } from './components/AICopilot';
import { HandoffModal } from './components/HandoffModal';
import { ProfileConfirmation } from './pages/ProfileConfirmation';
import { Catalog } from './pages/Catalog';
import { Compare } from './pages/Compare';
import { Consultant } from './pages/Consultant';
import { useAppStore } from './store/useAppStore';
import { useState } from 'react';


// Home Page - Premium Landing
const Home = () => {
  const toggleAiDrawer = useAppStore(state => state.toggleAiDrawer);
  const { customerProfile } = useAppStore();
  
  const hasProfile = customerProfile.budgetMaxVND || customerProfile.passengerCount;

  return (
    <div className="home-page">
      {/* Hero Section */}
      <section className="hero-section">
        <div className="hero-content">
          <span className="hero-eyebrow">VinFast Electric Vehicle</span>
          <h1>Tìm chiếc xe điện<br/>hoàn hảo cho bạn</h1>
          <p className="hero-subtitle">
            Công nghệ AI thông minh giúp bạn khám phá, so sánh và lựa chọn 
            xe VinFast phù hợp với nhu cầu và ngân sách của gia đình.
          </p>
          <div className="hero-actions">
            <Link to="/catalog" className="btn primary btn-lg">
              <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
                <path d="M10 18C14.4183 18 18 14.4183 18 10C18 5.58172 14.4183 2 10 2C5.58172 2 2 5.58172 2 10C2 14.4183 5.58172 18 10 18Z" stroke="currentColor" strokeWidth="1.5"/>
                <path d="M10 6V10L13 13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
              </svg>
              Khám phá xe
            </Link>
            <button onClick={() => toggleAiDrawer(true)} className="btn blue btn-lg">
              <span className="ai-icon">✦</span>
              Nhờ AI tư vấn
            </button>
          </div>
        </div>
        <div className="hero-visual">
          <div className="car-showcase">
            <div className="car-silhouette">VF</div>
            <div className="car-glow"></div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="features-section">
        <div className="feature-card">
          <div className="feature-icon blue">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
              <path d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </div>
          <h3>AI Thông minh</h3>
          <p>Hỏi đáp tự nhiên, hiểu nhu cầu và gợi ý xe phù hợp nhất</p>
        </div>
        <div className="feature-card">
          <div className="feature-icon green">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
              <path d="M3 6h18M3 12h18M3 18h18" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
              <circle cx="8" cy="6" r="2" fill="currentColor"/>
              <circle cx="16" cy="12" r="2" fill="currentColor"/>
              <circle cx="11" cy="18" r="2" fill="currentColor"/>
            </svg>
          </div>
          <h3>So sánh chi tiết</h3>
          <p>Xem side-by-side thông số kỹ thuật, giá cả và tính năng</p>
        </div>
        <div className="feature-card">
          <div className="feature-icon purple">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
              <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
              <circle cx="9" cy="7" r="4" stroke="currentColor" strokeWidth="1.5"/>
              <path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </div>
          <h3>Tư vấn 1-1</h3>
          <p>Kết nối trực tiếp với đội ngũ tư vấn VinFast</p>
        </div>
      </section>

      {/* Quick Actions */}
      {hasProfile && (
        <section className="quick-section">
          <h2>Hồ sơ của bạn</h2>
          <div className="quick-stats">
            {customerProfile.budgetMaxVND && (
              <div className="stat-badge">
                <span className="stat-icon">💰</span>
                <span>Tối đa {(customerProfile.budgetMaxVND / 1_000_000).toFixed(0)} triệu</span>
              </div>
            )}
            {customerProfile.passengerCount && (
              <div className="stat-badge">
                <span className="stat-icon">👥</span>
                <span>{customerProfile.passengerCount} chỗ</span>
              </div>
            )}
            {customerProfile.usageModes.length > 0 && (
              <div className="stat-badge">
                <span className="stat-icon">🚗</span>
                <span>{customerProfile.usageModes.join(', ')}</span>
              </div>
            )}
          </div>
          <Link to="/profile" className="btn outline">Xem chi tiết hồ sơ</Link>
        </section>
      )}
    </div>
  );
};


// App Layout with Top Bar
const AppLayout = ({ children }: { children: React.ReactNode }) => {
  const [showHandoff, setShowHandoff] = useState(false);
  const [handoffSuccess, setHandoffSuccess] = useState(false);
  
  const handleHandoffSuccess = () => {
    setShowHandoff(false);
    setHandoffSuccess(true);
  };

  return (
    <div className="app">
      {/* Top Bar - VinFast Branding */}
      <header className="topbar">
        <Link to="/" className="brand">
          <div className="brand-logo">
            <span>V</span>
          </div>
          <span className="brand-text">VinFast</span>
        </Link>
        
        <nav className="nav">
          <Link to="/" className="nav-link">Trang chủ</Link>
          <Link to="/catalog" className="nav-link">Danh mục xe</Link>
          <Link to="/compare" className="nav-link">So sánh</Link>
          <Link to="/profile" className="nav-link">Tư vấn của tôi</Link>
        </nav>
        
        <div className="topbar-actions">
          <button 
            className="ai-assist-btn"
            onClick={() => useAppStore.getState().toggleAiDrawer(true)}
          >
            <span>✦</span>
            AI Assistant
          </button>
          <Link to="/consultant" className="btn outline btn-sm">
            Advisor App
          </Link>
          <div className="user-avatar">N</div>
        </div>
      </header>

      {/* Main Content */}
      <main className="shell">
        {children}
      </main>

      {/* Handoff Modal */}
      <HandoffModal 
        isOpen={showHandoff}
        onClose={() => setShowHandoff(false)}
        onSuccess={handleHandoffSuccess}
      />

      {/* AI Copilot */}
      <AICopilot />
    </div>
  );
};


// Main App Router
function App() {
  return (
    <Router>
      <AppLayout>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/catalog" element={<Catalog />} />
          <Route path="/compare" element={<Compare />} />
          <Route path="/profile" element={<ProfileConfirmation />} />
          <Route path="/consultant" element={<Consultant />} />
        </Routes>
      </AppLayout>
    </Router>
  );
}

export default App;
