import { useEffect, useRef, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { ALL_BUDGET_SCOPE, EXPENSE_CATEGORIES } from '../../lib/constants.js';
import { formatRupiahDigitsInput } from '../../lib/currency.js';
import { triggerErrorShake } from '../../lib/motion.js';
import { validateBudgetLimit } from '../../lib/validators.js';
import { BottomSheet } from '../ui/BottomSheet.jsx';
import { Spinner } from '../ui/Spinner.jsx';

const SCOPE_OPTIONS = [
  { value: ALL_BUDGET_SCOPE, label: 'Total Bulanan' },
  ...EXPENSE_CATEGORIES.map((cat) => ({ value: cat, label: cat })),
];

export function BudgetFormSheet({
  open,
  existingBudgets = [],
  initialScope = ALL_BUDGET_SCOPE,
  onClose,
  onSave,
  onDelete,
}) {
  const formRef = useRef(null);
  const [scope, setScope] = useState(ALL_BUDGET_SCOPE);
  const [limitDisplay, setLimitDisplay] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    const nextScope = initialScope || ALL_BUDGET_SCOPE;
    setScope(nextScope);
    const match = existingBudgets.find((b) => b.category === nextScope);
    setLimitDisplay(match ? formatRupiahDigitsInput(match.limit_amount) : '');
    setError('');
  }, [open, initialScope, existingBudgets]);

  const currentExisting = existingBudgets.find((b) => b.category === scope);

  function handleScopeSelect(nextScope) {
    setScope(nextScope);
    const match = existingBudgets.find((b) => b.category === nextScope);
    setLimitDisplay(match ? formatRupiahDigitsInput(match.limit_amount) : '');
    setError('');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const validation = validateBudgetLimit(limitDisplay);
    if (validation.error) {
      setError(validation.error);
      triggerErrorShake(formRef.current);
      return;
    }

    setBusy(true);
    setError('');
    try {
      await onSave({ category: scope, limitAmount: validation.value });
      onClose();
    } catch (err) {
      setError(err.message || 'Gagal menyimpan batas budget.');
      triggerErrorShake(formRef.current);
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    if (!currentExisting) return;
    setBusy(true);
    setError('');
    try {
      await onDelete({ id: currentExisting.id });
      onClose();
    } catch (err) {
      setError(err.message || 'Gagal menghapus batas budget.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <BottomSheet
      open={open}
      title="Atur Batas Budget Bulanan"
      titleId="budget-sheet-title"
      disableClose={busy}
      onClose={onClose}
    >
      <form ref={formRef} className="form-stack" onSubmit={handleSubmit} noValidate>
        {error && (
          <div className="alert alert--danger" role="alert">
            {error}
          </div>
        )}

        <div className="field">
          <span className="field__label">Cakupan Budget</span>
          <div className="chip-grid" role="radiogroup" aria-label="Pilih cakupan budget">
            {SCOPE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                role="radio"
                aria-checked={scope === opt.value}
                className={`cat-chip t-press t-focus-ring${
                  scope === opt.value ? ' is-selected' : ''
                }`}
                onClick={() => handleScopeSelect(opt.value)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <label className="field__label" htmlFor="budget-limit-input">
            Batas Maksimal (IDR)
          </label>
          <input
            id="budget-limit-input"
            className="field__input tabular"
            type="text"
            inputMode="numeric"
            placeholder="Contoh: 2.000.000"
            value={limitDisplay}
            onChange={(e) => setLimitDisplay(formatRupiahDigitsInput(e.target.value))}
            required
          />
        </div>

        <div className="action-grid">
          <button
            type="button"
            className="btn btn--soft t-press t-focus-ring"
            onClick={onClose}
            disabled={busy}
          >
            Batal
          </button>
          <button
            type="submit"
            className="btn btn--primary t-press t-focus-ring"
            disabled={busy}
          >
            {busy && <Spinner size={16} label="Menyimpan" />}
            <span>{busy ? 'Menyimpan...' : 'Simpan Target'}</span>
          </button>
        </div>

        {currentExisting && (
          <button
            type="button"
            className="btn btn--danger btn--full t-press t-focus-ring"
            onClick={handleDelete}
            disabled={busy}
          >
            <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
            <span>Hapus Batas Ini</span>
          </button>
        )}
      </form>
    </BottomSheet>
  );
}
