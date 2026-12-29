export function Spinner({ size = 18, label = 'Memuat' }) {
  return (
    <span className="t-spinner" role="status" aria-label={label}>
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle className="t-spinner-track" cx="12" cy="12" r="9" strokeWidth="2.5" />
        <circle
          className="t-spinner-arc"
          cx="12"
          cy="12"
          r="9"
          pathLength="100"
          strokeWidth="2.5"
          strokeLinecap="round"
          transform="rotate(-90 12 12)"
        />
      </svg>
    </span>
  );
}
