/** Stage bar: each consultation stage's share of one scope's leads (a showroom, a consultant, the system). */
import { LEAD_STAGES } from '../../lib/consultantTheme';
import type { PerformanceSummary } from '../../types/api';

export function StageStrip({ s }: { s: PerformanceSummary }) {
  if (!s.total) return <p className="consult__muted">Chưa có lead.</p>;
  return (
    <div className="ov-strip">
      <div className="ov-strip__bar" role="img" aria-label={LEAD_STAGES.map((st) => `${st.label}: ${s[st.key]}`).join(', ')}>
        {LEAD_STAGES.map((st) => (s[st.key] ? <span key={st.key} style={{ flexGrow: s[st.key], background: st.color }} /> : null))}
      </div>
      <ul className="ov-strip__legend">
        {LEAD_STAGES.map((st) => (
          <li key={st.key}><span style={{ background: st.color }} />{st.label}<strong className="tnum">{s[st.key]}</strong></li>
        ))}
      </ul>
    </div>
  );
}
