import { useEffect, useRef, useState } from 'react';
import { formatRupiah } from '../../lib/currency.js';

/**
 * Animates only changed digits with a directional cross-fade (transitions-dev 36).
 */
export function SubtleNumber({ value, formatter = formatRupiah }) {
  const formatted = formatter(value);
  const prevRef = useRef({ value, text: formatted });
  const [animState, setAnimState] = useState({
    animating: false,
    dir: 1,
    prevText: formatted,
    key: 0,
  });

  useEffect(() => {
    const prev = prevRef.current;
    if (prev.value === value && prev.text === formatted) return;

    const dir = value >= prev.value ? 1 : -1;
    const prevText = prev.text;
    prevRef.current = { value, text: formatted };

    setAnimState((state) => ({
      animating: true,
      dir,
      prevText,
      key: state.key + 1,
    }));

    const timer = window.setTimeout(() => {
      setAnimState((state) => ({ ...state, animating: false }));
    }, 480);

    return () => window.clearTimeout(timer);
  }, [value, formatted]);

  const sameLength = animState.prevText.length === formatted.length;

  return (
    <span
      key={animState.animating ? animState.key : 'idle'}
      className={`t-subtle-number${animState.animating ? ' is-animating' : ''}`}
      style={{ '--subtle-dir': animState.dir }}
      aria-label={formatted}
    >
      {!animState.animating
        ? formatted
        : Array.from(formatted).map((ch, idx) => {
            const oldCh = sameLength ? animState.prevText[idx] : '';
            if (sameLength && oldCh === ch) {
              return (
                <span key={idx} aria-hidden="true">
                  {ch}
                </span>
              );
            }
            return (
              <span key={idx} className="t-subtle-slot" aria-hidden="true">
                {sameLength && <span className="t-subtle-old">{oldCh}</span>}
                <span className="t-subtle-new">{ch}</span>
              </span>
            );
          })}
    </span>
  );
}
