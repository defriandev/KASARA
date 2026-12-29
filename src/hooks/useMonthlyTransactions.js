import { useCallback, useEffect, useMemo, useState } from 'react';
import { getJakartaCurrentMonth } from '../lib/date.js';
import { calculateMonthlySummary, mergeAndSortTransactions } from '../lib/finance.js';
import {
  createExpense,
  createIncome,
  deleteTransaction,
  fetchMonthlyTransactions,
} from '../services/transactions.js';

export function useMonthlyTransactions(userId, yearMonth = getJakartaCurrentMonth()) {
  const [incomes, setIncomes] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    if (!userId) {
      setIncomes([]);
      setExpenses([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');
    try {
      const result = await fetchMonthlyTransactions({ yearMonth, userId });
      setIncomes(result.incomes);
      setExpenses(result.expenses);
    } catch (err) {
      setError(err.message || 'Gagal memuat data transaksi.');
    } finally {
      setLoading(false);
    }
  }, [userId, yearMonth]);

  useEffect(() => {
    reload();
  }, [reload]);

  const summary = useMemo(
    () => calculateMonthlySummary(incomes, expenses, yearMonth),
    [incomes, expenses, yearMonth]
  );

  const transactions = useMemo(
    () => mergeAndSortTransactions(incomes, expenses),
    [incomes, expenses]
  );

  const addIncome = useCallback(
    async (payload) => {
      const created = await createIncome({ ...payload, userId });
      await reload();
      return created;
    },
    [userId, reload]
  );

  const addExpense = useCallback(
    async (payload) => {
      const created = await createExpense({ ...payload, userId });
      await reload();
      return created;
    },
    [userId, reload]
  );

  const removeTransaction = useCallback(
    async ({ type, id }) => {
      await deleteTransaction({ userId, type, id });
      await reload();
    },
    [userId, reload]
  );

  return {
    yearMonth,
    incomes,
    expenses,
    transactions,
    summary,
    loading,
    error,
    reload,
    addIncome,
    addExpense,
    removeTransaction,
  };
}
