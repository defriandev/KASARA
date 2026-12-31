import { useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Plus, Wallet } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AppShell } from '../components/layout/AppShell.jsx';
import { BalanceCard } from '../components/transactions/BalanceCard.jsx';
import { BudgetFormSheet } from '../components/transactions/BudgetFormSheet.jsx';
import { BudgetOverviewCard } from '../components/transactions/BudgetOverviewCard.jsx';
import { CategoryBreakdownCard } from '../components/transactions/CategoryBreakdownCard.jsx';
import { TransactionInspector } from '../components/transactions/TransactionInspector.jsx';
import { TransactionItem } from '../components/transactions/TransactionItem.jsx';
import { TransactionSkeleton } from '../components/transactions/TransactionSkeleton.jsx';
import { BrandMark } from '../components/ui/BrandMark.jsx';
import { MonthSelector } from '../components/ui/MonthSelector.jsx';
import { SubtleNumber } from '../components/ui/SubtleNumber.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useSelectedMonth } from '../context/MonthContext.jsx';
import { useMonthlyTransactions } from '../hooks/useMonthlyTransactions.js';
import { ALL_BUDGET_SCOPE } from '../lib/constants.js';
import { formatRupiah } from '../lib/currency.js';

export function DashboardPage() {
  const { user, profile } = useAuth();
  const { selectedMonth, setSelectedMonth } = useSelectedMonth();
  const [selectedTx, setSelectedTx] = useState(null);
  const [budgetSheetOpen, setBudgetSheetOpen] = useState(false);
  const [budgetInitialScope, setBudgetInitialScope] = useState(ALL_BUDGET_SCOPE);

  const {
    transactions,
    summary,
    categoryBreakdown,
    budgets,
    budgetProgress,
    loading,
    error,
    editTransaction,
    removeTransaction,
    saveBudget,
    removeBudget,
  } = useMonthlyTransactions(user?.id, selectedMonth);

  const greetingName =
    profile?.display_name || (user?.email ? user.email.split('@')[0] : 'Pengguna');
  const recentTransactions = transactions.slice(0, 5);

  function handleOpenBudgetSheet(scope = ALL_BUDGET_SCOPE) {
    setBudgetInitialScope(scope);
    setBudgetSheetOpen(true);
  }

  async function handleUpdateTransaction(payload) {
    await editTransaction(payload);
    if (payload.transactionDate?.slice(0, 7) !== selectedMonth) {
      setSelectedMonth(payload.transactionDate.slice(0, 7));
    }
  }

  return (
    <AppShell>
      <header className="app-header">
        <BrandMark />
        <span className="period-chip">IDR (WIB)</span>
      </header>

      <section aria-label="Sapaan pengguna">
        <h1 style={{ margin: 0, fontSize: 21, fontWeight: 700, letterSpacing: '-0.015em' }}>
          Halo, {greetingName}
        </h1>
        <p style={{ margin: '2px 0 0', fontSize: 13, color: 'var(--color-text-muted)' }}>
          Ringkasan arus kas bulan terpilih
        </p>
      </section>

      <MonthSelector yearMonth={selectedMonth} onChange={setSelectedMonth} />

      <BalanceCard summary={summary} />

      <section className="summary-grid" aria-label="Ringkasan pemasukan dan pengeluaran">
        <div className="card">
          <div className="summary-card__label">
            <ArrowDownLeft
              size={14}
              strokeWidth={2.4}
              color="var(--color-success)"
              aria-hidden="true"
            />
            <span>Total Pemasukan</span>
          </div>
          <div className="summary-card__value tabular">
            <SubtleNumber value={summary.totalIncome} formatter={formatRupiah} />
          </div>
        </div>

        <div className="card">
          <div className="summary-card__label">
            <ArrowUpRight
              size={14}
              strokeWidth={2.4}
              color="var(--color-danger)"
              aria-hidden="true"
            />
            <span>Total Pengeluaran</span>
          </div>
          <div className="summary-card__value tabular">
            <SubtleNumber value={summary.totalExpense} formatter={formatRupiah} />
          </div>
        </div>
      </section>

      <section className="action-grid" aria-label="Tambah transaksi">
        <Link to="/income/new" className="btn btn--soft t-press t-focus-ring">
          <Plus size={18} strokeWidth={2.2} aria-hidden="true" />
          <span>Pemasukan</span>
        </Link>
        <Link to="/expense/new" className="btn btn--secondary t-press t-focus-ring">
          <Plus size={18} strokeWidth={2.2} aria-hidden="true" />
          <span>Pengeluaran</span>
        </Link>
      </section>

      {error && (
        <div className="alert alert--danger" role="alert">
          {error}
        </div>
      )}

      {!loading && (
        <>
          <BudgetOverviewCard
            budgetProgress={budgetProgress}
            onOpenSheet={handleOpenBudgetSheet}
          />
          <CategoryBreakdownCard breakdown={categoryBreakdown} />
        </>
      )}

      <section aria-label="Transaksi terbaru">
        <div className="section-head">
          <h2>Transaksi Terbaru</h2>
          <Link to="/history" className="link-btn t-focus-ring">
            Lihat Semua
          </Link>
        </div>

        {loading ? (
          <TransactionSkeleton rows={3} />
        ) : recentTransactions.length === 0 ? (
          <div className="card empty-state">
            <Wallet
              size={28}
              strokeWidth={1.8}
              color="var(--color-text-secondary)"
              aria-hidden="true"
            />
            <h3 className="empty-state__title">Belum ada transaksi di bulan ini</h3>
            <p className="empty-state__desc">
              Catat pemasukan atau pengeluaran pertama Anda untuk melihat sisa dana bulan ini.
            </p>
          </div>
        ) : (
          <div className="tx-list">
            {recentTransactions.map((tx) => (
              <TransactionItem
                key={`${tx.type}-${tx.id}`}
                transaction={tx}
                onSelect={setSelectedTx}
              />
            ))}
          </div>
        )}
      </section>

      <TransactionInspector
        transaction={selectedTx}
        onClose={() => setSelectedTx(null)}
        onUpdate={handleUpdateTransaction}
        onDelete={removeTransaction}
      />

      <BudgetFormSheet
        open={budgetSheetOpen}
        existingBudgets={budgets}
        initialScope={budgetInitialScope}
        onClose={() => setBudgetSheetOpen(false)}
        onSave={saveBudget}
        onDelete={removeBudget}
      />
    </AppShell>
  );
}
