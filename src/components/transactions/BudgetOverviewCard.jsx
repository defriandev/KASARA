import { Target } from 'lucide-react';
import { ALL_BUDGET_SCOPE } from '../../lib/constants.js';
import { formatRupiah } from '../../lib/currency.js';

function BudgetMeterRow({ entry, label, onEdit }) {
  const statusLabel =
    entry.statusTone === 'danger'
      ? entry.isExceeded
        ? 'Melebihi batas'
        : 'Batas tercapai'
      : entry.statusTone === 'warning'
        ? 'Mendekati batas'
        : 'Aman';

  return (
    <button
      type="button"
      onClick={() => onEdit(entry.category)}
      className="breakdown-row t-focus-ring"
      style={{
        width: '100%',
        padding: 0,
        border: 'none',
        background: 'transparent',
        textAlign: 'left',
      }}
    >
      <div className="breakdown-row__head">
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <span className="breakdown-row__title">{label}</span>
          <span className={`status-pill is-${entry.statusTone}`}>{statusLabel}</span>
        </div>
        <span className="tabular breakdown-row__meta">
          {entry.rawPercentage.toLocaleString('id-ID')}%
        </span>
      </div>

      <div className="meter-track" aria-hidden="true">
        <div
          className={`meter-fill is-${entry.statusTone}`}
          style={{ '--value': Math.max(0, Math.min(1, entry.percentage / 100)) }}
        />
      </div>

      <div
        className="tabular"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          fontSize: 12,
          color: 'var(--color-text-muted)',
        }}
      >
        <span>
          Terpakai {formatRupiah(entry.spentAmount)} / {formatRupiah(entry.limitAmount)}
        </span>
        <span>
          {entry.remainingAmount >= 0
            ? `Sisa ${formatRupiah(entry.remainingAmount)}`
            : `Lewat ${formatRupiah(Math.abs(entry.remainingAmount))}`}
        </span>
      </div>
    </button>
  );
}

export function BudgetOverviewCard({ budgetProgress, onOpenSheet }) {
  const { overall, categories } = budgetProgress;
  const hasBudgets = Boolean(overall) || categories.length > 0;

  return (
    <section className="card form-stack" aria-label="Target budget bulanan">
      <div className="section-head" style={{ marginBottom: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
          <Target size={16} strokeWidth={2} color="var(--color-primary)" aria-hidden="true" />
          <h2>Target Budget Bulan Ini</h2>
        </div>
        <button
          type="button"
          className="link-btn t-focus-ring"
          onClick={() => onOpenSheet(ALL_BUDGET_SCOPE)}
        >
          {hasBudgets ? 'Atur Budget' : '+ Pasang Budget'}
        </button>
      </div>

      {!hasBudgets ? (
        <p style={{ margin: 0, fontSize: 13, color: 'var(--color-text-muted)' }}>
          Pasang batas pengeluaran bulanan atau per kategori agar pemakaian dana tetap terkontrol.
        </p>
      ) : (
        <div className="breakdown-list">
          {overall && (
            <BudgetMeterRow
              entry={overall}
              label="Total Pengeluaran Bulanan"
              onEdit={onOpenSheet}
            />
          )}
          {categories.map((entry) => (
            <BudgetMeterRow
              key={entry.id || entry.category}
              entry={entry}
              label={`Kategori: ${entry.category}`}
              onEdit={onOpenSheet}
            />
          ))}
        </div>
      )}
    </section>
  );
}
