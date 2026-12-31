import { useEffect, useMemo, useState } from 'react';
import { Download, ReceiptText, Search, X } from 'lucide-react';
import { AppShell } from '../components/layout/AppShell.jsx';
import { TransactionInspector } from '../components/transactions/TransactionInspector.jsx';
import { TransactionItem } from '../components/transactions/TransactionItem.jsx';
import { TransactionSkeleton } from '../components/transactions/TransactionSkeleton.jsx';
import { MonthSelector } from '../components/ui/MonthSelector.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useSelectedMonth } from '../context/MonthContext.jsx';
import { useMonthlyTransactions } from '../hooks/useMonthlyTransactions.js';
import { EXPENSE_CATEGORIES } from '../lib/constants.js';
import { buildTransactionsCsv, downloadCsvFile } from '../lib/exportCsv.js';
import { filterTransactions } from '../lib/finance.js';

const TYPE_OPTIONS = [
  { value: 'all', label: 'Semua' },
  { value: 'income', label: 'Pemasukan' },
  { value: 'expense', label: 'Pengeluaran' },
];

export function HistoryPage() {
  const { user } = useAuth();
  const { selectedMonth, setSelectedMonth } = useSelectedMonth();
  const [dateFilter, setDateFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTx, setSelectedTx] = useState(null);

  const {
    transactions,
    loading,
    error,
    editTransaction,
    removeTransaction,
  } = useMonthlyTransactions(user?.id, selectedMonth);

  useEffect(() => {
    if (dateFilter && !dateFilter.startsWith(`${selectedMonth}-`)) {
      setDateFilter('');
    }
  }, [selectedMonth, dateFilter]);

  const filteredTransactions = useMemo(
    () =>
      filterTransactions(transactions, {
        dateFilter,
        typeFilter,
        categoryFilter,
        searchQuery,
      }),
    [transactions, dateFilter, typeFilter, categoryFilter, searchQuery]
  );

  const hasActiveFilter =
    Boolean(dateFilter) ||
    typeFilter !== 'all' ||
    categoryFilter !== 'all' ||
    Boolean(searchQuery.trim());

  function handleResetFilters() {
    setDateFilter('');
    setTypeFilter('all');
    setCategoryFilter('all');
    setSearchQuery('');
  }

  function handleExportCsv() {
    if (filteredTransactions.length === 0) return;
    const csv = buildTransactionsCsv(filteredTransactions);
    downloadCsvFile({
      filename: `kasara-${selectedMonth}.csv`,
      content: csv,
    });
  }

  async function handleUpdateTransaction(payload) {
    await editTransaction(payload);
    if (payload.transactionDate?.slice(0, 7) !== selectedMonth) {
      setSelectedMonth(payload.transactionDate.slice(0, 7));
    }
  }

  return (
    <AppShell>
      <header className="page-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <h1>Riwayat Transaksi</h1>
        <button
          type="button"
          className="btn btn--soft t-press t-focus-ring"
          style={{ minHeight: 40, padding: '8px 12px', fontSize: 13 }}
          onClick={handleExportCsv}
          disabled={loading || filteredTransactions.length === 0}
        >
          <Download size={15} strokeWidth={2} aria-hidden="true" />
          <span>Ekspor CSV</span>
        </button>
      </header>

      <MonthSelector yearMonth={selectedMonth} onChange={setSelectedMonth} />

      <section className="card form-stack" aria-label="Pencarian dan filter riwayat">
        <div className="field">
          <label className="field__label" htmlFor="history-search">
            Cari Transaksi
          </label>
          <div className="field__input-wrap">
            <input
              id="history-search"
              className="field__input"
              type="search"
              placeholder="Cari nama toko, keterangan, atau kategori..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery ? (
              <button
                type="button"
                className="icon-btn field__input-action t-press t-press--icon t-focus-ring"
                aria-label="Hapus pencarian"
                onClick={() => setSearchQuery('')}
              >
                <X size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            ) : (
              <span
                className="icon-btn field__input-action"
                style={{ pointerEvents: 'none', color: 'var(--color-text-secondary)' }}
                aria-hidden="true"
              >
                <Search size={16} strokeWidth={2} />
              </span>
            )}
          </div>
        </div>

        <div className="segmented-row" role="tablist" aria-label="Filter tipe transaksi">
          {TYPE_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              role="tab"
              aria-selected={typeFilter === opt.value}
              className={`seg-btn t-focus-ring${typeFilter === opt.value ? ' is-active' : ''}`}
              onClick={() => {
                setTypeFilter(opt.value);
                if (opt.value === 'income') {
                  setCategoryFilter('all');
                }
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="action-grid">
          <div className="field">
            <label className="field__label" htmlFor="history-date-filter">
              Tanggal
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

          <div className="field">
            <label className="field__label" htmlFor="history-category-filter">
              Kategori
            </label>
            <select
              id="history-category-filter"
              className="field__input"
              value={categoryFilter}
              disabled={typeFilter === 'income'}
              onChange={(e) => setCategoryFilter(e.target.value)}
            >
              <option value="all">Semua Kategori</option>
              {EXPENSE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        {hasActiveFilter && (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
              Menampilkan {filteredTransactions.length} dari {transactions.length} transaksi
            </span>
            <button
              type="button"
              className="link-btn t-focus-ring"
              onClick={handleResetFilters}
            >
              Reset Filter
            </button>
          </div>
        )}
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
            {hasActiveFilter
              ? 'Tidak ada transaksi yang cocok dengan pencarian atau filter Anda.'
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
        onUpdate={handleUpdateTransaction}
        onDelete={removeTransaction}
      />
    </AppShell>
  );
}
