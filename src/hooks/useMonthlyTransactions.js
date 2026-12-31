import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createLatestRequestGuard } from '../lib/asyncGuard.js';
import { getJakartaCurrentMonth } from '../lib/date.js';
import {
  calculateBudgetProgress,
  calculateCategoryBreakdown,
  calculateMonthlySummary,
  mergeAndSortTransactions,
} from '../lib/finance.js';
import {
  createExpense,
  createIncome,
  deleteMonthlyBudget,
  deleteTransaction,
  fetchMonthlyBudgets,
  fetchMonthlyTransactions,
  saveMonthlyBudget,
  updateTransaction,
} from '../services/transactions.js';

export function useMonthlyTransactions(userId, yearMonth = getJakartaCurrentMonth()) {
  const [incomes, setIncomes] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [budgets, setBudgets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const guardRef = useRef(null);

  if (!guardRef.current) {
    guardRef.current = createLatestRequestGuard();
  }

  const reload = useCallback(async () => {
    const ticket = guardRef.current.next();

    if (!userId) {
      setIncomes([]);
      setExpenses([]);
      setBudgets([]);
      setError('');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');
    try {
      const [result, monthBudgets] = await Promise.all([
        fetchMonthlyTransactions({ yearMonth, userId }),
        fetchMonthlyBudgets({ yearMonth, userId }),
      ]);
      if (!ticket.isLatest()) return;
      setIncomes(result.incomes);
      setExpenses(result.expenses);
      setBudgets(monthBudgets);
    } catch (err) {
      if (!ticket.isLatest()) return;
      setError(err.message || 'Gagal memuat data transaksi.');
    } finally {
      if (ticket.isLatest()) {
        setLoading(false);
      }
    }
  }, [userId, yearMonth]);

  useEffect(() => {
    reload();
    return () => {
      guardRef.current?.invalidate();
    };
  }, [reload]);

  const summary = useMemo(
    () => calculateMonthlySummary(incomes, expenses, yearMonth),
    [incomes, expenses, yearMonth]
  );

  const transactions = useMemo(
    () => mergeAndSortTransactions(incomes, expenses),
    [incomes, expenses]
  );

  const categoryBreakdown = useMemo(
    () => calculateCategoryBreakdown(expenses, yearMonth),
    [expenses, yearMonth]
  );

  const budgetProgress = useMemo(
    () => calculateBudgetProgress({ budgets, expenses, yearMonth }),
    [budgets, expenses, yearMonth]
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

  const editTransaction = useCallback(
    async (payload) => {
      const updated = await updateTransaction({ ...payload, userId });
      await reload();
      return updated;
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

  const saveBudget = useCallback(
    async ({ category, limitAmount }) => {
      const saved = await saveMonthlyBudget({
        userId,
        yearMonth,
        category,
        limitAmount,
      });
      await reload();
      return saved;
    },
    [userId, yearMonth, reload]
  );

  const removeBudget = useCallback(
    async ({ id }) => {
      await deleteMonthlyBudget({ userId, id });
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
    categoryBreakdown,
    budgets,
    budgetProgress,
    loading,
    error,
    reload,
    addIncome,
    addExpense,
    editTransaction,
    removeTransaction,
    saveBudget,
    removeBudget,
  };
}
