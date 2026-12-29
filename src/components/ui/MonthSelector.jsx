import { ChevronLeft, ChevronRight } from 'lucide-react';
import { formatMonthLabel, shiftMonth } from '../../lib/date.js';

export function MonthSelector({ yearMonth, onChange }) {
  return (
    <div className="month-selector" role="group" aria-label="Pemilih bulan">
      <button
        type="button"
        className="icon-btn t-press t-press--icon t-focus-ring"
        aria-label="Bulan sebelumnya"
        onClick={() => onChange(shiftMonth(yearMonth, -1))}
      >
        <ChevronLeft size={20} strokeWidth={2} aria-hidden="true" />
      </button>
      <span className="month-selector__label">{formatMonthLabel(yearMonth)}</span>
      <button
        type="button"
        className="icon-btn t-press t-press--icon t-focus-ring"
        aria-label="Bulan berikutnya"
        onClick={() => onChange(shiftMonth(yearMonth, 1))}
      >
        <ChevronRight size={20} strokeWidth={2} aria-hidden="true" />
      </button>
    </div>
  );
}
