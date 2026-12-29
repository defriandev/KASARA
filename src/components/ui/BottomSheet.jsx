import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Accessible bottom sheet modal implementing:
 * - transitions-dev drawer slide/fade animation (mount -> open -> close -> unmount)
 * - Focus movement inside dialog on open, Tab focus trap, Escape to close,
 *   and focus restoration to the opener on close (WCAG / ui-ux-pro-max).
 */
export function BottomSheet({
  open,
  title,
  titleId,
  disableClose = false,
  onClose,
  children,
}) {
  const [rendered, setRendered] = useState(open);
  const [sheetState, setSheetState] = useState(open ? 'open' : 'closed');
  const panelRef = useRef(null);
  const openerRef = useRef(null);
  const closeTimerRef = useRef(null);

  useEffect(() => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }

    if (open) {
      openerRef.current = document.activeElement;
      setRendered(true);
      let raf2 = 0;
      const raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => {
          setSheetState('open');
          panelRef.current?.focus({ preventScroll: true });
        });
      });
      return () => {
        cancelAnimationFrame(raf1);
        cancelAnimationFrame(raf2);
      };
    }

    setSheetState('closed');
    closeTimerRef.current = setTimeout(() => {
      setRendered(false);
      if (openerRef.current && typeof openerRef.current.focus === 'function') {
        openerRef.current.focus();
      }
    }, 210);

    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;

    function handleKeyDown(event) {
      if (event.key === 'Escape' && !disableClose) {
        event.preventDefault();
        onClose();
        return;
      }

      if (event.key === 'Tab' && panelRef.current) {
        const focusables = Array.from(
          panelRef.current.querySelectorAll(FOCUSABLE_SELECTOR)
        );
        if (focusables.length === 0) {
          event.preventDefault();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, disableClose, onClose]);

  if (!rendered) return null;

  return (
    <div
      className="t-sheet"
      data-state={sheetState}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <div
        className="t-sheet-overlay"
        onClick={() => {
          if (!disableClose) onClose();
        }}
      />
      <div ref={panelRef} className="t-sheet-panel" tabIndex={-1}>
        <div className="t-sheet-handle" aria-hidden="true" />
        <div className="modal-sheet__head">
          <h2 id={titleId} className="modal-sheet__title">
            {title}
          </h2>
          <button
            type="button"
            className="icon-btn t-press t-press--icon t-focus-ring"
            aria-label="Tutup dialog"
            onClick={onClose}
            disabled={disableClose}
          >
            <X size={20} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
