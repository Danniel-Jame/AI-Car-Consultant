import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useAuthStore } from '../store/authStore';
import { apiErrorMessage } from '../lib/api';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { PageHead } from '../components/layout/PageHead';
import { fadeUp } from '../lib/motion';

export function AdminLogin() {
  const loginAdmin = useAuthStore((s) => s.loginAdmin);
  const status = useAuthStore((s) => s.status);
  const navigate = useNavigate();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const busy = status === 'loading';

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await loginAdmin(username, password);
      navigate('/admin', { replace: true });
    } catch (err) {
      setError(apiErrorMessage(err));
    }
  }

  function fillDemo() {
    setUsername('admin.demo@p088.local');
    setPassword('Bu9E4wefALKDbioR5gPPXnvrVhpRPvZp');
  }

  return (
    <motion.div variants={fadeUp} initial="hidden" animate="show" style={{ maxWidth: 460, margin: '64px auto', padding: '0 16px' }}>
      <PageHead
        eyebrow="Quản trị hệ thống"
        title="Đăng nhập Admin"
        subtitle="Cổng quản trị danh mục sản phẩm, media, bảng màu và phân công leads."
      />
      <Card padding="lg">
        <form onSubmit={onSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <Input
            label="Tên đăng nhập / Email Admin"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="admin.demo@p088.local"
            required
          />
          <Input
            label="Mật khẩu"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            placeholder="••••••••"
            required
          />
          {error && (
            <div role="alert" style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, padding: '10px 14px', color: '#b91c1c', fontSize: 13 }}>
              {error}
            </div>
          )}
          <Button type="submit" variant="primary" disabled={busy}>
            {busy ? 'Đang xác thực...' : 'Đăng nhập Quản trị viên'}
          </Button>

          <button
            type="button"
            onClick={fillDemo}
            style={{
              background: '#f8fafc',
              border: '1px dashed #cbd5e1',
              borderRadius: 8,
              padding: '8px 12px',
              fontSize: 12,
              color: '#475569',
              cursor: 'pointer',
              fontWeight: 500,
            }}
          >
            ⚡ Điền tài khoản Admin thử nghiệm
          </button>
        </form>

        <div style={{ marginTop: 24, paddingTop: 16, borderTop: '1px solid #f1f5f9', display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
          <Link to="/login" style={{ color: '#64748b', textDecoration: 'none' }}>
            ← Đăng nhập Khách hàng
          </Link>
          <Link to="/consultant/login" style={{ color: '#64748b', textDecoration: 'none' }}>
            Cổng Tư vấn viên →
          </Link>
        </div>
      </Card>
    </motion.div>
  );
}
