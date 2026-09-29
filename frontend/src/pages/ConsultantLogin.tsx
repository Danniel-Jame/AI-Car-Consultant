/** Dedicated consultant entry — same token flow, role decides landing. */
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

export function ConsultantLogin() {
  const loginCustomer = useAuthStore((s) => s.loginCustomer);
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
      const user = await loginCustomer(username, password);
      if (user.role !== 'consultant') {
        setError('Tài khoản này không phải tư vấn viên. Vui lòng dùng tài khoản consultant.');
        return;
      }
      navigate('/consultant', { replace: true });
    } catch (err) {
      setError(apiErrorMessage(err));
    }
  }

  return (
    <motion.div variants={fadeUp} initial="hidden" animate="show" style={{ maxWidth: 440, margin: '48px auto' }}>
      <PageHead eyebrow="Consultant CRM" title="Đăng nhập tư vấn viên" subtitle="Khu vực vận hành nội bộ" />
      <Card padding="lg">
        <form onSubmit={onSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <Input label="Tên đăng nhập" value={username} onChange={(e) => setUsername(e.target.value)} required />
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
        </form>
        <p style={{ marginTop: 16, textAlign: 'center' }}>
          <Link to="/login">Đăng nhập khách hàng</Link>
        </p>
      </Card>
    </motion.div>
  );
}
