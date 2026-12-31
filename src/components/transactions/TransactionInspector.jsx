import { useState } from 'react';
import { ConfirmDialog } from '../ui/ConfirmDialog.jsx';
import { TransactionDetailModal } from './TransactionDetailModal.jsx';
import { TransactionEditSheet } from './TransactionEditSheet.jsx';

export function TransactionInspector({ transaction, onClose, onUpdate, onDelete }) {
  const [editingTx, setEditingTx] = useState(null);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');

  async function handleConfirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    setError('');
    try {
      await onDelete({ type: pendingDelete.type, id: pendingDelete.id });
      setPendingDelete(null);
      onClose();
    } catch (err) {
      setError(err.message || 'Gagal menghapus transaksi.');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <TransactionDetailModal
        transaction={pendingDelete || editingTx ? null : transaction}
        onClose={onClose}
        onRequestEdit={(tx) => setEditingTx(tx)}
        onRequestDelete={(tx) => {
          setError('');
          setPendingDelete(tx);
        }}
      />

      <TransactionEditSheet
        transaction={editingTx}
        onClose={() => setEditingTx(null)}
        onSave={async (payload) => {
          await onUpdate(payload);
          setEditingTx(null);
          onClose();
        }}
      />

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Konfirmasi Hapus"
        message={`Hapus transaksi "${pendingDelete?.description || ''}"? Data yang dihapus tidak dapat dikembalikan.`}
        error={error}
        confirmLabel="Ya, Hapus"
        danger
        busy={deleting}
        onCancel={() => {
          setError('');
          setPendingDelete(null);
        }}
        onConfirm={handleConfirmDelete}
      />
    </>
  );
}
