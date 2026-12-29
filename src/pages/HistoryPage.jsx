import { useEffect, useMemo, useState } from 'react';
import { ReceiptText } from 'lucide-react';
import { AppShell } from '../components/layout/AppShell.jsx';
import { TransactionInspector } from '../components/transactions/TransactionInspector.jsx';
import { TransactionItem } from '../components/transactions/TransactionItem.jsx';
import { TransactionSkeleton } from '../components/transactions/TransactionSkeleton.jsx';
import { MonthSelector } from '../components/ui/MonthSelector.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useSelectedMonth } from '../context/MonthContext.jsx';
import { useMonthlyTransactions } from '../hooks/useMonthlyTransactions.js';

export function HistoryPage() {
  const { user } = useAuth();
  const { selectedMonth, setSelectedMonth } = useSelectedMonth();
  const [dateFilter, setDateFilter] = useState('');
  const [selectedTx, setSelectedTx] = useState(null);

  const {
    transactions,
    loading,
    error,
    removeTransaction,
  } = useMonthlyTransactions(user?.id, selectedMonth);

  useEffect(() => {
    if (dateFilter && !dateFilter.startsWith(`${selectedMonth}-`)) {
      setDateFilter('');
    }
  }, [selectedMonth, dateFilter]);

  const filteredTransactions = useMemo(() => {
    if (!dateFilter) return transactions;
    return transactions.filter((tx) => tx.transaction_date === dateFilter);
  }, [transactions, dateFilter]);

  return (
    <AppShell>
      <header className="page-header">
        <h1>Riwayat Transaksi</h1>
      </header>

      <MonthSelector yearMonth={selectedMonth} onChange={setSelectedMonth} />

      <section className="card" aria-label="Filter berdasarkan tanggal">
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8 }}>
          <div className="field" style={{ flex: 1 }}>
            <label className="field__label" htmlFor="history-date-filter">
              Filter Tanggal Spesifik
            </label>
            <input
              id="history-date-filter"
              className="field__input"
              type="date"
              value={dateFilter}
              onChange={(e) => {
                const val = e.target.value;
                setDateFilter(val);
                if (val && /^\d{4}-\d{2}-\d{2}$/.test(val)) {
                  const chosenMonth = val.slice(0, 7);
                  if (chosenMonth !== selectedMonth) {
                    setSelectedMonth(chosenMonth);
                  }
                }
              }}
            />
          </div>
          {dateFilter && (
            <button
              type="button"
              className="btn btn--soft t-press t-focus-ring"
              onClick={() => setDateFilter('')}
            >
              Reset
            </button>
          )}
        </div>
      </section>

      {error && (
        <div className="alert alert--danger" role="alert">
          {error}
        </div>
      )}

      {loading ? (
        <TransactionSkeleton rows={4} />
      ) : filteredTransactions.length === 0 ? (
        <div className="card empty-state">
          <ReceiptText
            size={28}
            strokeWidth={1.8}
            color="var(--color-text-secondary)"
            aria-hidden="true"
          />
          <h2 className="empty-state__title">Tidak ada transaksi</h2>
          <p className="empty-state__desc">
            {dateFilter
              ? 'Tidak ada transaksi pada tanggal yang dipilih.'
              : 'Belum ada transaksi tercatat pada bulan ini.'}
          </p>
        </div>
      ) : (
        <div className="tx-list">
          {filteredTransactions.map((tx) => (
            <TransactionItem
              key={`${tx.type}-${tx.id}`}
              transaction={tx}
              onSelect={setSelectedTx}
            />
          ))}
        </div>
      )}

      <TransactionInspector
        transaction={selectedTx}
        onClose={() => setSelectedTx(null)}
        onDelete={removeTransaction}
      />
    </AppShell>
  );
}
