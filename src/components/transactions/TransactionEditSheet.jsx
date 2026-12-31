import { useEffect, useRef, useState } from 'react';
import { EXPENSE_CATEGORIES, MAX_DESCRIPTION_LENGTH } from '../../lib/constants.js';
import { formatRupiahDigitsInput } from '../../lib/currency.js';
import { triggerErrorShake } from '../../lib/motion.js';
import { validateTransactionInput } from '../../lib/validators.js';
import { BottomSheet } from '../ui/BottomSheet.jsx';
import { Spinner } from '../ui/Spinner.jsx';

export function TransactionEditSheet({ transaction, onClose, onSave }) {
  const isExpense = transaction?.type === 'expense';
  const formRef = useRef(null);

  const [amountDisplay, setAmountDisplay] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [transactionDate, setTransactionDate] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!transaction) return;
    setAmountDisplay(formatRupiahDigitsInput(transaction.amount));
    setDescription(transaction.description || '');
    setCategory(transaction.category || EXPENSE_CATEGORIES[0]);
    setTransactionDate(transaction.transaction_date || '');
    setError('');
  }, [transaction]);

  async function handleSubmit(event) {
    event.preventDefault();
    if (!transaction) return;

    const validation = validateTransactionInput({
      amountRaw: amountDisplay,
      description,
      transactionDate,
      category: isExpense ? category : undefined,
      requireCategory: isExpense,
    });

    if (validation.error) {
      setError(validation.error);
      triggerErrorShake(formRef.current);
      return;
    }

    setSaving(true);
    setError('');
    try {
      await onSave({
        id: transaction.id,
        type: transaction.type,
        amount: validation.value.amount,
        description: validation.value.description,
        category: validation.value.category,
        transactionDate: validation.value.transactionDate,
      });
      onClose();
    } catch (err) {
      setError(err.message || 'Gagal memperbarui transaksi.');
      triggerErrorShake(formRef.current);
    } finally {
      setSaving(false);
    }
  }

  return (
    <BottomSheet
      open={Boolean(transaction)}
      title={isExpense ? 'Edit Pengeluaran' : 'Edit Pemasukan'}
      titleId="tx-edit-title"
      disableClose={saving}
      onClose={onClose}
    >
      {transaction && (
        <form ref={formRef} className="form-stack" onSubmit={handleSubmit} noValidate>
          {error && (
            <div className="alert alert--danger" role="alert">
              {error}
            </div>
          )}

          <div className="field">
            <label className="field__label" htmlFor="edit-tx-amount">
              Nominal (IDR)
            </label>
            <input
              id="edit-tx-amount"
              className="field__input tabular"
              type="text"
              inputMode="numeric"
              value={amountDisplay}
              onChange={(e) => setAmountDisplay(formatRupiahDigitsInput(e.target.value))}
              required
            />
          </div>

          <div className="field">
            <label className="field__label" htmlFor="edit-tx-desc">
              Keterangan
            </label>
            <input
              id="edit-tx-desc"
              className="field__input"
              type="text"
              maxLength={MAX_DESCRIPTION_LENGTH}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
            />
          </div>

          {isExpense && (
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
            <label className="field__label" htmlFor="edit-tx-date">
              Tanggal Transaksi (WIB)
            </label>
            <input
              id="edit-tx-date"
              className="field__input"
              type="date"
              value={transactionDate}
              onChange={(e) => setTransactionDate(e.target.value)}
              required
            />
          </div>

          <div className="action-grid">
            <button
              type="button"
              className="btn btn--soft t-press t-focus-ring"
              onClick={onClose}
              disabled={saving}
            >
              Batal
            </button>
            <button
              type="submit"
              className="btn btn--primary t-press t-focus-ring"
              disabled={saving}
            >
              {saving && <Spinner size={16} label="Menyimpan" />}
              <span>{saving ? 'Menyimpan...' : 'Simpan Perubahan'}</span>
            </button>
          </div>
        </form>
      )}
    </BottomSheet>
  );
}
