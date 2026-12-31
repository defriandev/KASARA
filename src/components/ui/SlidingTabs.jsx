import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';

/**
 * Segmented tabs with an animated sliding active pill (transitions-dev 16).
 */
export function SlidingTabs({ options, value, onChange, ariaLabel }) {
  const barRef = useRef(null);
  const pillRef = useRef(null);
  const tabRefs = useRef(new Map());
  const mountedRef = useRef(false);

  const syncPill = useCallback((animate) => {
    const pill = pillRef.current;
    const activeTab = tabRefs.current.get(value);
    if (!pill || !activeTab) return;

    if (!animate) {
      pill.style.transition = 'none';
    }
    pill.style.transform = `translateX(${activeTab.offsetLeft}px)`;
    pill.style.width = `${activeTab.offsetWidth}px`;
    if (!animate) {
      pill.getBoundingClientRect();
      pill.style.transition = '';
    }
  }, [value]);

  useLayoutEffect(() => {
    const shouldAnimate = mountedRef.current;
    mountedRef.current = true;
    syncPill(shouldAnimate);
  }, [syncPill]);

  useEffect(() => {
    function handleResize() {
      syncPill(false);
    }
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [syncPill]);

  return (
    <div ref={barRef} className="t-tabs" role="tablist" aria-label={ariaLabel}>
      <span ref={pillRef} className="t-tabs-pill" aria-hidden="true" />
      {options.map((opt) => {
        const isSelected = value === opt.value;
        return (
          <button
            key={opt.value}
            ref={(el) => {
              if (el) tabRefs.current.set(opt.value, el);
              else tabRefs.current.delete(opt.value);
            }}
            type="button"
            role="tab"
            aria-selected={isSelected}
            className="t-tab t-focus-ring"
            onClick={() => onChange(opt.value)}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
