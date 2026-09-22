import { BrowserRouter as Router, Routes, Route, Link } from 'react-router-dom';
import './index.css';

// Placeholder Pages
const Home = () => (
  <div className="p-8">
    <h1 className="text-2xl font-bold">Trang Chủ (Customer)</h1>
    <Link to="/catalog" className="text-blue-500 underline mt-4 block">Xem danh sách xe</Link>
    <Link to="/consultant" className="text-blue-500 underline block">Dành cho Tư vấn viên</Link>
  </div>
);

const Catalog = () => (
  <div className="p-8">
    <h1 className="text-2xl font-bold">Danh sách xe</h1>
    <Link to="/" className="text-blue-500 underline mt-4 block">Về trang chủ</Link>
  </div>
);

const ConsultantDashboard = () => (
  <div className="p-8">
    <h1 className="text-2xl font-bold">Consultant Workspace</h1>
    <Link to="/" className="text-blue-500 underline mt-4 block">Về trang chủ</Link>
  </div>
);

function App() {
  return (
    <Router>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/catalog" element={<Catalog />} />
        <Route path="/consultant" element={<ConsultantDashboard />} />
      </Routes>
    </Router>
  );
}

export default App;
