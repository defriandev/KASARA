import { BottomSheet } from './BottomSheet.jsx';
import { Spinner } from './Spinner.jsx';

export function ConfirmDialog({
  open,
  title,
  message,
  error = '',
  confirmLabel = 'Konfirmasi',
  cancelLabel = 'Batal',
  danger = false,
  busy = false,
  onConfirm,
  onCancel,
}) {
  return (
    <BottomSheet
      open={open}
      title={title}
      titleId="confirm-dialog-title"
      disableClose={busy}
      onClose={onCancel}
    >
      <p style={{ margin: 0, fontSize: 14, color: 'var(--color-text-muted)' }}>
        {message}
      </p>
      {error && (
        <div className="alert alert--danger" role="alert">
          {error}
        </div>
      )}
      <div className="action-grid">
        <button
          type="button"
          className="btn btn--soft t-press t-focus-ring"
          onClick={onCancel}
          disabled={busy}
        >
          {cancelLabel}
        </button>
        <button
          type="button"
          className={`btn t-press t-focus-ring ${danger ? 'btn--danger' : 'btn--primary'}`}
          onClick={onConfirm}
          disabled={busy}
        >
          {busy && <Spinner size={16} label="Memproses" />}
          <span>{busy ? 'Memproses...' : confirmLabel}</span>
        </button>
      </div>
    </BottomSheet>
  );
}
