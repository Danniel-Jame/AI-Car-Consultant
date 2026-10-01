/** Hero search — compact hero search control (reference geometry).
 * Presentational; Home owns query state, submit logic and translated copy. */
interface Props {
  value: string;
  onChange: (v: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  placeholder: string;
  ariaLabel: string;
}

export function HeroSearch({ value, onChange, onSubmit, placeholder, ariaLabel }: Props) {
  return (
    <form className="home-search" onSubmit={onSubmit} role="search">
      <input
        type="search"
        name="model"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        autoComplete="off"
      />
      <button type="submit" aria-label={ariaLabel}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
          <circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 5 5" />
        </svg>
      </button>
    </form>
  );
}
