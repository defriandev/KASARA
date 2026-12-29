import { Trash2 } from 'lucide-react';
import { formatRupiah } from '../../lib/currency.js';
import { formatDisplayDate } from '../../lib/date.js';
import { BottomSheet } from '../ui/BottomSheet.jsx';

export function TransactionDetailModal({ transaction, onClose, onRequestDelete }) {
  const isIncome = transaction?.type === 'income';

  return (
    <BottomSheet
      open={Boolean(transaction)}
      title="Detail Transaksi"
      titleId="tx-detail-title"
      onClose={onClose}
    >
      {transaction && (
        <>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 14 }}>
            <div>
              <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>Nominal</div>
              <div
                className="tabular"
                style={{
                  fontSize: 24,
                  fontWeight: 700,
                  color: isIncome ? 'var(--color-success)' : 'var(--color-danger)',
                }}
              >
                {isIncome
                  ? `+${formatRupiah(transaction.amount)}`
                  : `-${formatRupiah(transaction.amount)}`}
              </div>
            </div>
            <div>
              <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>Keterangan</div>
              <div style={{ fontWeight: 600 }}>{transaction.description}</div>
            </div>
            <div>
              <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>Tipe</div>
              <div>{isIncome ? 'Pemasukan' : `Pengeluaran (${transaction.category})`}</div>
            </div>
            <div>
              <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
                Tanggal Transaksi
              </div>
              <div>{formatDisplayDate(transaction.transaction_date)}</div>
            </div>
          </div>

          <div className="action-grid">
            <button
              type="button"
              className="btn btn--soft t-press t-focus-ring"
              onClick={onClose}
            >
              Tutup
            </button>
            <button
              type="button"
              className="btn btn--danger t-press t-focus-ring"
              onClick={() => onRequestDelete(transaction)}
            >
              <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
              <span>Hapus</span>
            </button>
          </div>
        </>
      )}
    </BottomSheet>
  );
}
