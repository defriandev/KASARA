import { isDateInMonth } from './date.js';

/**
 * Converts a BIGINT-compatible integer or string into a safe integer.
 */
export function toSafeInteger(value) {
  if (typeof value === 'number') {
    return Number.isSafeInteger(value) ? value : 0;
  }
  if (typeof value === 'string' && /^-?\d+$/.test(value.trim())) {
    const parsed = Number(value.trim());
    return Number.isSafeInteger(parsed) ? parsed : 0;
  }
  return 0;
}

/**
 * Computes monthly balance, remaining percentage, and progress bar ratio.
 * Guarantees zero NaN / Infinity when Total Income is 0 and preserves negative balances.
 */
export function calculateMonthlySummary(incomes = [], expenses = [], yearMonth = null) {
  const filteredIncomes = yearMonth
    ? incomes.filter((item) => isDateInMonth(item.transaction_date, yearMonth))
    : incomes;
  const filteredExpenses = yearMonth
    ? expenses.filter((item) => isDateInMonth(item.transaction_date, yearMonth))
    : expenses;

  const totalIncome = filteredIncomes.reduce(
    (sum, item) => sum + toSafeInteger(item.amount),
    0
  );
  const totalExpense = filteredExpenses.reduce(
    (sum, item) => sum + toSafeInteger(item.amount),
    0
  );

  const remainingBalance = totalIncome - totalExpense;
  const isNegative = remainingBalance < 0;

  let remainingPercentage = 0;
  if (totalIncome > 0) {
    remainingPercentage = Number(((remainingBalance / totalIncome) * 100).toFixed(1));
  }

  let usagePercentage = 0;
  if (totalIncome === 0) {
    usagePercentage = totalExpense > 0 ? 100 : 0;
  } else {
    const rawUsage = (totalExpense / totalIncome) * 100;
    usagePercentage = Math.min(100, Math.max(0, Number(rawUsage.toFixed(1))));
  }

  let statusTone = 'success';
  if (isNegative || (totalIncome === 0 && totalExpense > 0) || usagePercentage >= 100) {
    statusTone = 'danger';
  } else if (usagePercentage >= 75) {
    statusTone = 'warning';
  }

  return {
    totalIncome,
    totalExpense,
    remainingBalance,
    remainingPercentage,
    usagePercentage,
    isNegative,
    statusTone,
  };
}

/**
 * Normalizes and sorts incomes + expenses newest first.
 */
export function mergeAndSortTransactions(incomes = [], expenses = []) {
  const normalizedIncomes = incomes.map((item) => ({
    ...item,
    amount: toSafeInteger(item.amount),
    type: 'income',
    category: null,
  }));

  const normalizedExpenses = expenses.map((item) => ({
    ...item,
    amount: toSafeInteger(item.amount),
    type: 'expense',
  }));

  return [...normalizedIncomes, ...normalizedExpenses].sort((a, b) => {
    if (a.transaction_date !== b.transaction_date) {
      return a.transaction_date < b.transaction_date ? 1 : -1;
    }
    const createdA = a.created_at || '';
    const createdB = b.created_at || '';
    if (createdA !== createdB) {
      return createdA < createdB ? 1 : -1;
    }
    return 0;
  });
}
