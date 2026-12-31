/**
 * Cross-fades two icons in the same grid slot with scale + blur (transitions-dev 09).
 */
export function IconSwap({ active, iconA, iconB }) {
  return (
    <span className="t-icon-swap" data-state={active ? 'b' : 'a'} aria-hidden="true">
      <span className="t-icon" data-icon="a">
        {iconA}
      </span>
      <span className="t-icon" data-icon="b">
        {iconB}
      </span>
    </span>
  );
}
