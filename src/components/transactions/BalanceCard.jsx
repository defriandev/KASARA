import { formatRupiah } from '../../lib/currency.js';
import { SubtleNumber } from '../ui/SubtleNumber.jsx';

export function BalanceCard({ summary }) {
  const {
    totalIncome,
    remainingBalance,
    remainingPercentage,
    usagePercentage,
    isNegative,
    statusTone,
  } = summary;

  const formattedRemainingPct =
    totalIncome === 0
      ? '0% · Belum ada pemasukan'
      : `${remainingPercentage.toLocaleString('id-ID')}% tersisa`;

  const progressClass =
    statusTone === 'danger'
      ? 't-progress-fill is-danger'
      : statusTone === 'warning'
        ? 't-progress-fill is-warning'
        : 't-progress-fill';

  return (
    <section className="balance-card" aria-label="Ringkasan sisa uang bulan terpilih">
      <div className="balance-card__top">
        <div>
          <div className="balance-card__label">Sisa Uang Bulan Ini</div>
          <div
            className={`balance-card__amount tabular${isNegative ? ' is-negative' : ''}`}
          >
            <SubtleNumber value={remainingBalance} formatter={formatRupiah} />
          </div>
        </div>
        <span
          className={`pct-badge tabular${
            isNegative || statusTone === 'danger' ? ' is-danger' : ''
          }`}
        >
          {formattedRemainingPct}
        </span>
      </div>

      <div className="progress-wrap">
        <div className="progress-meta">
          <span>Penggunaan Dana</span>
          <span className="tabular">
            {usagePercentage.toLocaleString('id-ID')}% terpakai
          </span>
        </div>
        <div
          className="t-progress"
          role="progressbar"
          aria-label="Persentase penggunaan pemasukan"
          aria-valuenow={usagePercentage}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className={progressClass}
            style={{ '--value': Math.max(0, Math.min(1, usagePercentage / 100)) }}
          />
        </div>
      </div>
    </section>
  );
}
