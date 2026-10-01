/** Shared 3-step wizard progress — used by Compare and TCO flows. */
import './WizardSteps.css';

export function WizardSteps({ active, labels }: { active: number; labels: string[] }) {
  return (
    <ol className="wizard" aria-label="Progress">
      {labels.map((label, i) => {
        const n = i + 1;
        return (
          <li
            key={label}
            className={`wizard__step${n === active ? ' is-active' : ''}${n < active ? ' is-done' : ''}`}
            aria-current={n === active ? 'step' : undefined}
          >
            <span className="wizard__num" aria-hidden="true">{n < active ? '✓' : n}</span>
            {label}
          </li>
        );
      })}
    </ol>
  );
}
