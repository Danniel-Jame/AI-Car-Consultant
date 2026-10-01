/**
 * ProfileSummary — compact display of customer profile chips
 * Shown in the AI copilot drawer header
 */

import { motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { Pill } from '../ui/Pill';
import { usageLabelT } from '../../lib/format';
import './ProfileSummary.css';

export interface ProfileSummaryProps {
  profile: {
    budgetMaxVND: number | null;
    passengerCount: number | null;
    usageModes: string[];
  };
  formatPrice: (v: number) => string;
}

export const ProfileSummary = ({ profile, formatPrice }: ProfileSummaryProps) => {
  const { t } = useTranslation();
  const hasAny =
    profile.budgetMaxVND ||
    profile.passengerCount ||
    profile.usageModes.length > 0;

  if (!hasAny) return null;

  return (
    <motion.div
      className="vf-prof"
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32 }}
    >
      <div className="vf-prof__chips">
        {profile.budgetMaxVND && (
          <Pill variant="blue" icon={<span>💰</span>}>
            {formatPrice(profile.budgetMaxVND)}
          </Pill>
        )}
        {profile.passengerCount && (
          <Pill variant="purple" icon={<span>👥</span>}>
            {t('profile.seatsValue', { v: profile.passengerCount })}
          </Pill>
        )}
        {profile.usageModes.map((u) => (
          <Pill key={u} variant="neutral">
            {usageLabelT(u, t)}
          </Pill>
        ))}
      </div>
    </motion.div>
  );
};
