/** Customer login — token + role come from the backend. */
import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useAuthStore } from '../store/authStore';
import { apiErrorMessage, ApiError } from '../lib/api';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { PageHead } from '../components/layout/PageHead';
import { fadeUp } from '../lib/motion';

export function Login() {
  const loginCustomer = useAuthStore((s) => s.loginCustomer);
  const continueAsGuest = useAuthStore((s) => s.continueAsGuest);
  const status = useAuthStore((s) => s.status);
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? '/catalog';

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  const busy = status === 'loading';

  async function afterAuth(role: string) {
    if (role === 'consultant') navigate('/consultant', { replace: true });
    else navigate(from, { replace: true });
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const user = await loginCustomer(username, password);
      await afterAuth(user.role);
    } catch (err) {
      setError(apiErrorMessage(err));
    }
  }

  async function onGuest() {
    setError(null);
    try {
      const user = await continueAsGuest();
      await afterAuth(user.role);
    } catch (err) {
      if (!(err instanceof ApiError)) setError('Không thể tạo phiên khách.');
    }
  }

  return (
    <motion.div variants={fadeUp} initial="hidden" animate="show" style={{ maxWidth: 440, margin: '48px auto' }}>
      <PageHead eyebrow="Tài khoản" title="Đăng nhập" subtitle="Dành cho khách hàng VinFast" />
      <Card padding="lg">
        <form onSubmit={onSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <Input
            label="Tên đăng nhập"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
            required
          />
          <Input
            label="Mật khẩu"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
          />
          {error && (
            <p role="alert" style={{ color: '#b42318', margin: 0 }}>
              {error}
            </p>
          )}
          <Button type="submit" variant="primary" disabled={busy}>
            {busy ? 'Đang đăng nhập…' : 'Đăng nhập'}
          </Button>
          <Button type="button" variant="secondary" onClick={onGuest} disabled={busy}>
            Tiếp tục với tư cách khách
          </Button>
        </form>
        <p style={{ marginTop: 16, textAlign: 'center' }}>
          Chưa có tài khoản? <Link to="/register">Đăng ký</Link>
          {' · '}
          <Link to="/consultant/login">Tôi là tư vấn viên</Link>
        </p>
      </Card>
    </motion.div>
  );
}
