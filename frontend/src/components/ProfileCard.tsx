/**
 * ProfileCard — hiển thị tóm tắt hồ sơ và quick actions
 * Refactored: uses Card, Button, Pill primitives
 */

import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAppStore } from '../store/useAppStore';
import { Card } from './ui/Card';
import { Button } from './ui/Button';
import { Pill } from './ui/Pill';
import { usageLabelT } from '../lib/format';

interface ProfileCardProps {
  onRecommend?: () => void;
}

export const ProfileCard = ({ onRecommend }: ProfileCardProps) => {
  const { t, i18n } = useTranslation();
  const locale = i18n.language?.startsWith('en') ? 'en-US' : 'vi-VN';
  const { customerProfile, toggleAiDrawer } = useAppStore();

  const hasProfile =
    customerProfile.budgetMaxVND ||
    customerProfile.passengerCount ||
    customerProfile.usageModes.length > 0;

  if (!hasProfile) {
    return (
      <Card variant="elevated" padding="lg" className="profile-card profile-card--empty">
        <div className="profile-card__icon">✨</div>
        <h3>{t('misc.noProfile')}</h3>
        <p>{t('profileCard.emptyHint')}</p>
        <Button
          variant="ai"
          onClick={() => toggleAiDrawer(true)}
          leadingIcon={<span>✦</span>}
        >
          {t('profileCard.start')}
        </Button>
      </Card>
    );
  }

  return (
    <Card variant="elevated" padding="lg" className="profile-card">
      <header className="profile-card__head">
        <h3>{t('profile.myProfile')}</h3>
        <Link to="/profile" className="profile-card__link">
          {t('profileCard.detail')}
        </Link>
      </header>

      <div className="profile-card__fields">
        {customerProfile.budgetMaxVND && (
          <div className="profile-card__field">
            <Pill variant="blue" icon={<span>💰</span>}>
              {t('profile.budgetUpTo', { v: (customerProfile.budgetMaxVND / 1_000_000).toLocaleString(locale) })}
            </Pill>
          </div>
        )}
        {customerProfile.passengerCount && (
          <div className="profile-card__field">
            <Pill variant="purple" icon={<span>👥</span>}>
              {t('profile.seatsValue', { v: customerProfile.passengerCount })}
            </Pill>
          </div>
        )}
        {customerProfile.usageModes.length > 0 && (
          <div className="profile-card__field">
            <Pill variant="neutral" icon={<span>🚗</span>}>
              {usageLabelT(customerProfile.usageModes, t)}
            </Pill>
          </div>
        )}
      </div>

      <div className="profile-card__actions">
        <Button
          variant="ai"
          fullWidth
          onClick={onRecommend || (() => toggleAiDrawer(true))}
          leadingIcon={<span>✦</span>}
        >
          {t('profileCard.suggest')}
        </Button>
        <Link to="/catalog" style={{ width: '100%' }}>
          <Button variant="secondary" fullWidth>
            {t('profileCard.all')}
          </Button>
        </Link>
      </div>

      <style>{`
        .profile-card { display: flex; flex-direction: column; gap: var(--vf-space-4); }
        .profile-card--empty { text-align: center; align-items: center; }
        .profile-card--empty h3 { margin: 0; font-size: var(--vf-text-lg); }
        .profile-card--empty p { color: var(--vf-muted); margin: 0; }
        .profile-card__icon {
          width: 56px; height: 56px;
          display: inline-flex; align-items: center; justify-content: center;
          background: var(--vf-blue-50);
          color: var(--vf-blue-500);
          border-radius: 50%;
          font-size: 24px;
          margin: 0 auto;
        }
        .profile-card__head {
          display: flex; align-items: center; justify-content: space-between;
        }
        .profile-card__head h3 { margin: 0; font-size: var(--vf-text-md); font-weight: var(--vf-weight-bold); }
        .profile-card__link {
          font-size: var(--vf-text-sm); font-weight: var(--vf-weight-semibold);
          color: var(--vf-blue-600); text-decoration: none;
        }
        .profile-card__link:hover { text-decoration: underline; }
        .profile-card__fields {
          display: flex; flex-direction: column; gap: 8px;
        }
        .profile-card__field { display: flex; }
        .profile-card__actions {
          display: flex; flex-direction: column; gap: 10px;
          margin-top: var(--vf-space-2);
        }
      `}</style>
    </Card>
  );
};
