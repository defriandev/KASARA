import { PieChart } from 'lucide-react';
import { formatRupiah } from '../../lib/currency.js';

export function CategoryBreakdownCard({ breakdown }) {
  const { totalExpense, categories } = breakdown;

  return (
    <section className="card form-stack" aria-label="Ringkasan pengeluaran per kategori">
      <div className="section-head" style={{ marginBottom: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
          <PieChart size={16} strokeWidth={2} color="var(--color-primary)" aria-hidden="true" />
          <h2>Pengeluaran per Kategori</h2>
        </div>
        {totalExpense > 0 && (
          <span className="tabular" style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
            {categories.length} kategori
          </span>
        )}
      </div>

      {categories.length === 0 ? (
        <p style={{ margin: 0, fontSize: 13, color: 'var(--color-text-muted)' }}>
          Belum ada pengeluaran pada bulan ini.
        </p>
      ) : (
        <div className="breakdown-list">
          {categories.map((item) => (
            <div key={item.category} className="breakdown-row">
              <div className="breakdown-row__head">
                <div>
                  <span className="breakdown-row__title">{item.category}</span>{' '}
                  <span className="breakdown-row__meta">({item.count}x)</span>
                </div>
                <div className="tabular" style={{ fontWeight: 600 }}>
                  {formatRupiah(item.total)}{' '}
                  <span className="breakdown-row__meta">
                    ({item.percentage.toLocaleString('id-ID')}%)
                  </span>
                </div>
              </div>
              <div className="meter-track" aria-hidden="true">
                <div
                  className="meter-fill"
                  style={{ '--value': Math.max(0.02, Math.min(1, item.percentage / 100)) }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
