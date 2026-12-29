import { TransactionForm } from '../components/transactions/TransactionForm.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useSelectedMonth } from '../context/MonthContext.jsx';
import { createIncome } from '../services/transactions.js';

export function AddIncomePage() {
  const { user } = useAuth();
  const { setSelectedMonth } = useSelectedMonth();

  async function handleCreateIncome(values) {
    await createIncome({
      userId: user.id,
      amount: values.amount,
      description: values.description,
      transactionDate: values.transactionDate,
    });
    setSelectedMonth(values.transactionDate.slice(0, 7));
  }

  return (
    <TransactionForm
      title="Tambah Pemasukan"
      submitLabel="Simpan Pemasukan"
      descriptionPlaceholder="Contoh: Gaji Bulanan, Freelance"
      includeCategory={false}
      onSubmit={handleCreateIncome}
    />
  );
}
