/**
 * ProfileSummary — compact display of customer profile chips
 * Shown in the AI copilot drawer header
 */

import { motion } from 'framer-motion';
import { Pill } from '../ui/Pill';
import './ProfileSummary.css';

const USAGE_LABELS: Record<string, string> = {
  city: 'Đô thị',
  family: 'Gia đình',
  long_distance: 'Đường dài',
  mixed: 'Đa dụng',
  weekend_trip: 'Cuối tuần',
};

export interface ProfileSummaryProps {
  profile: {
    budgetMaxVND: number | null;
    passengerCount: number | null;
    usageModes: string[];
  };
  formatPrice: (v: number) => string;
}

export const ProfileSummary = ({ profile, formatPrice }: ProfileSummaryProps) => {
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
            {profile.passengerCount} chỗ
          </Pill>
        )}
        {profile.usageModes.map((u) => (
          <Pill key={u} variant="neutral">
            {USAGE_LABELS[u] ?? u}
          </Pill>
        ))}
      </div>
    </motion.div>
  );
};
