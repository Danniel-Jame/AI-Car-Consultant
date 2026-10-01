/** Hero CTA — nested-square action button in the reference geometry.
 * Presentational only; callers own routing and copy (already translated). */
import { Link } from 'react-router-dom';

interface Props {
  to: string;
  label: string;
  light?: boolean;
}

export function HeroCta({ to, label, light = false }: Props) {
  return (
    <Link to={to} className={`v-btn${light ? ' v-btn--light' : ''}`}>
      {label}
      <span className="v-btn__arrow" aria-hidden="true">→</span>
    </Link>
  );
}
