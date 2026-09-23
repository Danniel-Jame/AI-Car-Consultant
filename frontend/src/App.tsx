import { BrowserRouter as Router, Routes, Route, Link } from 'react-router-dom';
import './index.css';
import { AICopilot } from './components/AICopilot';
import { ProfileConfirmation } from './pages/ProfileConfirmation';
import { useAppStore } from './store/useAppStore';


// Placeholder Pages
const Home = () => {
  const toggleAiDrawer = useAppStore(state => state.toggleAiDrawer);
  return (
    <div className="p-8 max-w-5xl mx-auto">
      <h1 className="text-2xl font-bold mb-4">Trang Chủ (Customer)</h1>
      <p>Khám phá xe theo cách của bạn.</p>
      <div className="mt-6 flex gap-4">
        <Link to="/catalog" className="btn primary">Khám phá các mẫu xe</Link>
        <button onClick={() => toggleAiDrawer(true)} className="btn blue">✦ Nhờ AI tìm xe phù hợp</button>
      </div>
      <div className="mt-8">
        <Link to="/profile" className="text-blue-500 underline block mt-4">Xem hồ sơ nhu cầu (Profile)</Link>
        <Link to="/consultant" className="text-blue-500 underline block mt-4">Dành cho Tư vấn viên</Link>
      </div>
    </div>
  );
};

const Catalog = () => {
  const toggleAiDrawer = useAppStore(state => state.toggleAiDrawer);
  return (
    <div className="p-8 max-w-5xl mx-auto">
      <div className="breadcrumbs">Trang chủ › Danh mục xe</div>
      <h1 className="text-2xl font-bold">Danh sách xe</h1>
      <p className="mt-2 mb-6">Khám phá và lọc xe theo nhu cầu của bạn.</p>
      <button onClick={() => toggleAiDrawer(true)} className="btn blue mb-6">✦ Nhờ AI lọc giúp</button>
      <br />
      <Link to="/" className="text-blue-500 underline mt-4 block">← Về trang chủ</Link>
    </div>
  );
};

const ConsultantDashboard = () => (
  <div className="p-8 max-w-5xl mx-auto">
    <h1 className="text-2xl font-bold">Consultant Workspace</h1>
    <p>Giao diện dành riêng cho nhân viên tư vấn.</p>
    <Link to="/" className="text-blue-500 underline mt-4 block">← Về trang chủ</Link>
  </div>
);

const AppLayout = ({ children }: { children: React.ReactNode }) => {
  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <i className="brandmark"></i>
          <span>Xe X</span>
        </div>
        <nav className="nav">
          <Link to="/">Trang chủ</Link>
          <Link to="/catalog">Danh mục xe</Link>
          <Link to="/profile">Tư vấn của tôi</Link>
        </nav>
        <div className="top-actions">
          <div className="search">⌕ <span>Tìm kiếm xe...</span></div>
          <Link to="/consultant"><button className="btn sm">Advisor App</button></Link>
          <span className="avatar">N</span>
          <b>Nguyễn Văn A</b>
        </div>
      </header>
      <main className="shell">
        {children}
      </main>
      <AICopilot />
    </div>
  );
};

function App() {
  return (
    <Router>
      <AppLayout>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/catalog" element={<Catalog />} />
          <Route path="/profile" element={<ProfileConfirmation />} />
          <Route path="/consultant" element={<ConsultantDashboard />} />
        </Routes>
      </AppLayout>
    </Router>
  );
}

export default App;
