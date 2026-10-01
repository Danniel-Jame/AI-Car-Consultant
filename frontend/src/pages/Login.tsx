/** Customer login — token + role come from the backend. */
import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { useAuthStore } from '../store/authStore';
import { apiErrorMessage } from '../lib/api';
import { useAppStore } from '../store/useAppStore';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { PageHead } from '../components/layout/PageHead';
import { fadeUp } from '../lib/motion';

export function Login() {
  const { t } = useTranslation();
  const loginCustomer = useAuthStore((s) => s.loginCustomer);
  const status = useAuthStore((s) => s.status);
  const authError = useAuthStore((s) => s.error);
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

  function onGuest() {
    navigate('/catalog');
    useAppStore.getState().toggleAiDrawer(true);
  }

  return (
    <motion.div variants={fadeUp} initial="hidden" animate="show" style={{ maxWidth: 440, margin: '48px auto' }}>
      <PageHead eyebrow={t('auth.account')} title={t('auth.loginTitle')} subtitle={t('auth.loginSub')} />
      <Card padding="lg">
        {status === 'expired' && authError && (
          <p role="alert" style={{ color: '#926100', background: '#fff4d6', borderRadius: 8, padding: '10px 12px', margin: '0 0 12px' }}>
            {authError}
          </p>
        )}
        <form onSubmit={onSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <Input
            label={t('auth.username')}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
            required
          />
          <Input
            label={t('auth.password')}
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
            {busy ? t('auth.loggingIn') : t('auth.loginTitle')}
          </Button>
          <Button type="button" variant="secondary" onClick={onGuest} disabled={busy}>
            {t('auth.guestCta')}
          </Button>
        </form>
        <p style={{ marginTop: 16, textAlign: 'center' }}>
          {t('auth.noAccount')} <Link to="/register">{t('common.register')}</Link>
          {' · '}
          <Link to="/consultant/login">{t('auth.consultantCta')}</Link>
        </p>
      </Card>
    </motion.div>
  );
}
