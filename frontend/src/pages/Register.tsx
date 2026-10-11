/** Customer registration. */
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { useAuthStore } from '../store/authStore';
import { apiErrorMessage } from '../lib/api';
import { NEW_PASSWORD_MIN, sanitizeText, validateNewPassword, validateUsername } from '../lib/validators';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { PageHead } from '../components/layout/PageHead';
import { fadeUp } from '../lib/motion';

export function Register() {
  const { t } = useTranslation();
  const registerAsCustomer = useAuthStore((s) => s.registerAsCustomer);
  const status = useAuthStore((s) => s.status);
  const navigate = useNavigate();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const busy = status === 'loading';

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const errs: Record<string, string> = {};
    if (validateUsername(username)) errs.username = t('auth.errUsername', { defaultValue: 'Tên đăng nhập từ 3 đến 100 ký tự.' });
    if (validateNewPassword(password)) errs.password = t('auth.errNewPassword', { defaultValue: 'Mật khẩu cần ít nhất 8 ký tự.' });
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;
    try {
      await registerAsCustomer(sanitizeText(username, 100), password);
      navigate('/profile', { replace: true });
    } catch (err) {
      setError(apiErrorMessage(err));
    }
  }

  return (
    <motion.div variants={fadeUp} initial="hidden" animate="show" style={{ maxWidth: 440, margin: '48px auto' }}>
      <PageHead eyebrow={t('auth.account')} title={t('auth.registerTitle')} subtitle={t('auth.registerSub')} />
      <Card padding="lg">
        <form onSubmit={onSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }} noValidate>
          <Input
            label={t('auth.username')}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
            required
            maxLength={100}
            minLength={3}
            aria-invalid={fieldErrors.username ? true : undefined}
            error={fieldErrors.username}
          />
          <Input
            label={t('auth.password')}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
            required
            maxLength={72}
            minLength={NEW_PASSWORD_MIN}
            aria-invalid={fieldErrors.password ? true : undefined}
            error={fieldErrors.password}
          />
          {error && (
            <p role="alert" style={{ color: '#b42318', margin: 0 }}>
              {error}
            </p>
          )}
          <Button type="submit" variant="primary" disabled={busy}>
            {busy ? t('auth.registering') : t('auth.registerTitle')}
          </Button>
        </form>
        <p style={{ marginTop: 16, textAlign: 'center' }}>
          {t('auth.hasAccount')} <Link to="/login">{t('common.login')}</Link>
        </p>
      </Card>
    </motion.div>
  );
}
