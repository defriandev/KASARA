import { useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { EXPENSE_CATEGORIES, MAX_DESCRIPTION_LENGTH } from '../../lib/constants.js';
import { formatRupiahDigitsInput } from '../../lib/currency.js';
import { getJakartaToday } from '../../lib/date.js';
import { triggerErrorShake } from '../../lib/motion.js';
import { validateTransactionInput } from '../../lib/validators.js';
import { AppShell } from '../layout/AppShell.jsx';
import { Spinner } from '../ui/Spinner.jsx';

export function TransactionForm({
  title,
  submitLabel,
  descriptionPlaceholder,
  includeCategory = false,
  onSubmit,
}) {
  const navigate = useNavigate();
  const cardRef = useRef(null);
  const [amountDisplay, setAmountDisplay] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [transactionDate, setTransactionDate] = useState(() => getJakartaToday());
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    const validation = validateTransactionInput({
      amountRaw: amountDisplay,
      description,
      transactionDate,
      category,
      requireCategory: includeCategory,
    });

    if (validation.error) {
      setError(validation.error);
      triggerErrorShake(cardRef.current);
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      await onSubmit(validation.value);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err.message || 'Gagal menyimpan transaksi.');
      triggerErrorShake(cardRef.current);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AppShell showNav={false}>
      <header className="page-header">
        <button
          type="button"
          className="icon-btn t-press t-press--icon t-focus-ring"
          aria-label="Kembali"
          onClick={() => navigate(-1)}
        >
          <ArrowLeft size={20} strokeWidth={2} aria-hidden="true" />
        </button>
        <h1>{title}</h1>
      </header>

      <section ref={cardRef} className="card">
        {error && (
          <div className="alert alert--danger" role="alert" style={{ marginBottom: 14 }}>
            {error}
          </div>
        )}

        <form className="form-stack" onSubmit={handleSubmit} noValidate>
          <div className="field">
            <label className="field__label" htmlFor="tx-amount">
              Nominal (IDR)
            </label>
            <input
              id="tx-amount"
              className="field__input tabular"
              type="text"
              inputMode="numeric"
              placeholder="Contoh: 50.000"
              value={amountDisplay}
              onChange={(e) => setAmountDisplay(formatRupiahDigitsInput(e.target.value))}
              required
            />
          </div>

          <div className="field">
            <label className="field__label" htmlFor="tx-description">
              Keterangan
            </label>
            <input
              id="tx-description"
              className="field__input"
              type="text"
              maxLength={MAX_DESCRIPTION_LENGTH}
              placeholder={descriptionPlaceholder}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
            />
          </div>

          {includeCategory && (
            <div className="field">
              <span className="field__label">Kategori Pengeluaran</span>
              <div className="chip-grid" role="radiogroup" aria-label="Kategori pengeluaran">
                {EXPENSE_CATEGORIES.map((item) => (
                  <button
                    key={item}
                    type="button"
                    role="radio"
                    aria-checked={category === item}
                    className={`cat-chip t-press t-focus-ring${
                      category === item ? ' is-selected' : ''
                    }`}
                    onClick={() => setCategory(item)}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="field">
            <label className="field__label" htmlFor="tx-date">
              Tanggal Transaksi (WIB)
            </label>
            <input
              id="tx-date"
              className="field__input"
              type="date"
              value={transactionDate}
              onChange={(e) => setTransactionDate(e.target.value)}
              required
            />
          </div>

          <button
            type="submit"
            className="btn btn--primary btn--full t-press t-focus-ring"
            disabled={submitting}
          >
            {submitting && <Spinner size={16} label="Menyimpan" />}
            <span>{submitting ? 'Menyimpan...' : submitLabel}</span>
          </button>
        </form>
      </section>
    </AppShell>
  );
}
