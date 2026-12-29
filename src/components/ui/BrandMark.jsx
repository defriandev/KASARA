export function BrandMark({ size = 'md' }) {
  const dim = size === 'lg' ? 38 : 30;
  return (
    <div className={`brand-mark${size === 'lg' ? ' brand-mark--lg' : ''}`}>
      <img
        src="/favicon.svg"
        alt=""
        width={dim}
        height={dim}
        className="brand-mark__logo"
        aria-hidden="true"
      />
      <span>KASARA</span>
    </div>
  );
}
