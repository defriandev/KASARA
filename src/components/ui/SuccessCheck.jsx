/**
 * Animated SVG stroke-draw checkmark for completed actions (transitions-dev 10).
 */
export function SuccessCheck({ size = 18, color = 'currentColor' }) {
  return (
    <span className="t-success-check" data-state="in" aria-hidden="true">
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M5 13l4 4L19 7" />
      </svg>
    </span>
  );
}
