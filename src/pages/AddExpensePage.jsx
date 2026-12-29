import { TransactionForm } from '../components/transactions/TransactionForm.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useSelectedMonth } from '../context/MonthContext.jsx';
import { createExpense } from '../services/transactions.js';

export function AddExpensePage() {
  const { user } = useAuth();
  const { setSelectedMonth } = useSelectedMonth();

  async function handleCreateExpense(values) {
    await createExpense({
      userId: user.id,
      amount: values.amount,
      description: values.description,
      category: values.category,
      transactionDate: values.transactionDate,
    });
    setSelectedMonth(values.transactionDate.slice(0, 7));
  }

  return (
    <TransactionForm
      title="Tambah Pengeluaran"
      submitLabel="Simpan Pengeluaran"
      descriptionPlaceholder="Contoh: Makan Siang, Indomaret"
      includeCategory
      onSubmit={handleCreateExpense}
    />
  );
}
