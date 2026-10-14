/** Line icons for onboarding options (24px grid, currentColor). */
import type { ReactNode } from 'react';
import type { Priority, UsageType } from '../../types/api';

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.6"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

export const USAGE_ICONS: Record<UsageType, ReactNode> = {
  city: <Icon><path d="M3 21h18" /><path d="M5 21V8l5-3v16" /><path d="M10 21V10h9v11" /><path d="M13 13h3M13 16.5h3M7 10.5h1M7 14h1" /></Icon>,
  urban: <Icon><path d="M3 21h18" /><path d="M5 21V8l5-3v16" /><path d="M10 21V10h9v11" /></Icon>,
  family: <Icon><circle cx="8" cy="6.5" r="2.5" /><circle cx="16.5" cy="8.5" r="2" /><path d="M3.5 20v-3.5A4.5 4.5 0 0 1 8 12a4.5 4.5 0 0 1 4.5 4.5V20" /><path d="M13.5 20v-2.5a3 3 0 0 1 6 0V20" /></Icon>,
  long_distance: <Icon><path d="M9 3 5 21" /><path d="M15 3l4 18" /><path d="M12 5v2.5M12 11v2.5M12 17v2.5" /></Icon>,
  weekend_trip: <Icon><path d="M2.5 20h19" /><path d="M5 20 12 6l7 14" /><path d="M12 6v14" /><path d="M10 3.5 12 6l2-2.5" /></Icon>,
  mixed: <Icon><rect x="3.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.5" /><circle cx="17" cy="17" r="3.5" /></Icon>,
};

export const PRIORITY_ICONS: Record<Priority, ReactNode> = {
  range: <Icon><rect x="2.5" y="7.5" width="16" height="9" rx="2" /><path d="M21.5 10.5v3" /><path d="M9.5 9.5 7.5 12h4l-2 2.5" /></Icon>,
  budget: <Icon><path d="M4 7.5h14a2.5 2.5 0 0 1 2.5 2.5v7.5a2 2 0 0 1-2 2H5.5a2 2 0 0 1-2-2V7" /><path d="M3.5 7A2.5 2.5 0 0 1 6 4.5h10V7.5" /><circle cx="16" cy="13.5" r="1.2" /></Icon>,
  safety: <Icon><path d="M12 3 4.5 6v5.5c0 4.6 3.1 8 7.5 9.5 4.4-1.5 7.5-4.9 7.5-9.5V6L12 3Z" /><path d="m8.8 12 2.2 2.2 4.2-4.4" /></Icon>,
  comfort: <Icon><path d="M7 4.5h4a2 2 0 0 1 2 2V13H8.5a2 2 0 0 1-2-1.7L5.6 6.8A2 2 0 0 1 7 4.5Z" /><path d="M6 13h11.5a2 2 0 0 1 2 2v1.5h-14" /><path d="M8 16.5V20M17 16.5V20" /></Icon>,
  technology: <Icon><rect x="3" y="4.5" width="18" height="12" rx="2" /><path d="M8.5 20h7M12 16.5V20" /><path d="M7 12.5l3-3 2.5 2 4-4" /></Icon>,
  performance: <Icon><path d="M4.5 17.5a8.5 8.5 0 1 1 15 0" /><path d="m12 13 4-4.5" /><circle cx="12" cy="13.5" r="1.3" /><path d="M7 10.5l.8.6M12 6.5v1M17 10.5l-.8.6" /></Icon>,
  cargo: <Icon><path d="M3.5 8 12 4l8.5 4v8.5L12 20.5 3.5 16.5V8Z" /><path d="M3.5 8 12 12l8.5-4M12 12v8.5" /><path d="m7.7 6 8.6 4" /></Icon>,
};

/** Top-down cabin with `filled` seats lit, out of the layout for that size. */
export function SeatMap({ seats }: { seats: 4 | 5 | 7 }) {
  // Seat rects inside a 64×110 car outline: [x, y, w, h]
  const layouts: Record<4 | 5 | 7, number[][]> = {
    4: [[14, 30, 16, 18], [34, 30, 16, 18], [14, 58, 16, 18], [34, 58, 16, 18]],
    5: [[14, 28, 16, 17], [34, 28, 16, 17], [11, 56, 13, 17], [25.5, 56, 13, 17], [40, 56, 13, 17]],
    7: [[14, 24, 16, 15], [34, 24, 16, 15], [14, 47, 16, 15], [34, 47, 16, 15], [11, 70, 13, 14], [25.5, 70, 13, 14], [40, 70, 13, 14]],
  };
  const bodyH = seats === 4 ? 92 : seats === 5 ? 98 : 104;
  return (
    <svg viewBox="0 0 64 110" width="64" height="110" aria-hidden="true" className="onb-seatmap">
      <rect x="5" y={(110 - bodyH) / 2} width="54" height={bodyH} rx="20" className="onb-seatmap__body" />
      <path d={`M13 ${(110 - bodyH) / 2 + 14} Q32 ${(110 - bodyH) / 2 + 6} 51 ${(110 - bodyH) / 2 + 14}`} className="onb-seatmap__glass" />
      {layouts[seats].map(([x, y, w, h], i) => (
        <rect key={i} x={x} y={y} width={w} height={h} rx="4" className="onb-seatmap__seat" style={{ transitionDelay: `${i * 45}ms` }} />
      ))}
    </svg>
  );
}

export function CheckMark() {
  return (
    <svg viewBox="0 0 20 20" width="20" height="20" fill="none" aria-hidden="true">
      <path d="M5 10.4 8.4 13.8 15 6.8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
