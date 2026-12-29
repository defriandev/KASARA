import { ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import { formatRupiah } from '../../lib/currency.js';
import { formatDisplayDate } from '../../lib/date.js';

export function TransactionItem({ transaction, onSelect }) {
  const isIncome = transaction.type === 'income';
  const metaLabel = isIncome
    ? `Pemasukan · ${formatDisplayDate(transaction.transaction_date)}`
    : `${transaction.category} · ${formatDisplayDate(transaction.transaction_date)}`;

  return (
    <button
      type="button"
      className="tx-item t-press t-focus-ring"
      onClick={() => onSelect?.(transaction)}
    >
      <div className="tx-item__left">
        <div className={`tx-item__icon ${isIncome ? 'is-in' : 'is-out'}`}>
          {isIncome ? (
            <ArrowDownLeft size={18} strokeWidth={2} aria-hidden="true" />
          ) : (
            <ArrowUpRight size={18} strokeWidth={2} aria-hidden="true" />
          )}
        </div>
        <div style={{ minWidth: 0 }}>
          <div className="tx-item__title">{transaction.description}</div>
          <div className="tx-item__meta">{metaLabel}</div>
        </div>
      </div>
      <div className={`tx-item__amount tabular ${isIncome ? 'is-in' : 'is-out'}`}>
        {isIncome ? `+${formatRupiah(transaction.amount)}` : `-${formatRupiah(transaction.amount)}`}
      </div>
    </button>
  );
}
