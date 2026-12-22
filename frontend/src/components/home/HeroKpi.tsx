/** Hero KPI card — truthful project metric in the reference card geometry.
 * Callers pass real data (catalog totals) or static product-value text;
 * never fabricated sales numbers. */
interface Props {
  metric: React.ReactNode;
  label: string;
}

export function HeroKpi({ metric, label }: Props) {
  const isAi = metric === 'AI';
  return (
    <div className={`home-cine__badge${isAi ? ' home-cine__badge--ai' : ''}`}>
      <span className="home-cine__badge-icon" aria-hidden="true">{isAi ? '✦' : <svg width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="m5 10 2-5h10l2 5M5 10h14v8H5v-8ZM7 18v2m10-2v2M7 13h2m6 0h2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>}</span>
      <span className="home-cine__badge-copy"><strong className="tnum">{metric}</strong><span>{label}</span></span>
    </div>
  );
}
