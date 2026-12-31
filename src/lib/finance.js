import { ALL_BUDGET_SCOPE, EXPENSE_CATEGORIES } from './constants.js';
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

function getUsageTone(spentAmount, limitAmount) {
  if (limitAmount <= 0) return 'danger';
  if (spentAmount > limitAmount) return 'danger';
  const ratio = (spentAmount / limitAmount) * 100;
  if (ratio >= 100) return 'danger';
  if (ratio >= 75) return 'warning';
  return 'success';
}

function buildBudgetProgressEntry(budget, spentAmount) {
  const limitAmount = toSafeInteger(budget.limit_amount);
  const safeSpent = toSafeInteger(spentAmount);
  const remainingAmount = limitAmount - safeSpent;
  const rawPct = limitAmount > 0 ? (safeSpent / limitAmount) * 100 : 0;
  const percentage = Math.min(100, Math.max(0, Number(rawPct.toFixed(1))));

  return {
    id: budget.id,
    category: budget.category,
    yearMonth: budget.year_month,
    limitAmount,
    spentAmount: safeSpent,
    remainingAmount,
    percentage,
    rawPercentage: Number(rawPct.toFixed(1)),
    isExceeded: safeSpent > limitAmount,
    statusTone: getUsageTone(safeSpent, limitAmount),
  };
}

/**
 * Aggregates integer expenses per category for the selected month.
 */
export function calculateCategoryBreakdown(expenses = [], yearMonth = null) {
  const scopedExpenses = yearMonth
    ? expenses.filter((item) => isDateInMonth(item.transaction_date, yearMonth))
    : expenses;

  const totals = new Map();
  const counts = new Map();
  let totalExpense = 0;

  for (const item of scopedExpenses) {
    const amount = toSafeInteger(item.amount);
    if (amount <= 0) continue;
    const cat = EXPENSE_CATEGORIES.includes(item.category) ? item.category : 'Lainnya';
    totals.set(cat, (totals.get(cat) || 0) + amount);
    counts.set(cat, (counts.get(cat) || 0) + 1);
    totalExpense += amount;
  }

  const categories = Array.from(totals.entries())
    .map(([category, total]) => ({
      category,
      total,
      count: counts.get(category) || 0,
      percentage: totalExpense > 0 ? Number(((total / totalExpense) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.total - a.total || a.category.localeCompare(b.category));

  return { totalExpense, categories };
}

/**
 * Computes progress for overall monthly budget ('ALL') and optional per-category limits.
 */
export function calculateBudgetProgress({ budgets = [], expenses = [], yearMonth = null }) {
  const { totalExpense, categories: breakdown } = calculateCategoryBreakdown(expenses, yearMonth);
  const spentByCategory = new Map(breakdown.map((row) => [row.category, row.total]));

  const scopedBudgets = yearMonth
    ? budgets.filter((item) => item.year_month === yearMonth)
    : budgets;

  const overallBudget = scopedBudgets.find((b) => b.category === ALL_BUDGET_SCOPE);
  const overall = overallBudget ? buildBudgetProgressEntry(overallBudget, totalExpense) : null;

  const categoryBudgets = scopedBudgets
    .filter((b) => b.category !== ALL_BUDGET_SCOPE)
    .map((b) => buildBudgetProgressEntry(b, spentByCategory.get(b.category) || 0))
    .sort(
      (a, b) =>
        EXPENSE_CATEGORIES.indexOf(a.category) - EXPENSE_CATEGORIES.indexOf(b.category)
    );

  return { overall, categories: categoryBudgets };
}

/**
 * Filters normalized transactions by date, type ('all'|'income'|'expense'), category, and search query.
 */
export function filterTransactions(
  transactions = [],
  { dateFilter = '', typeFilter = 'all', categoryFilter = 'all', searchQuery = '' } = {}
) {
  const cleanSearch = String(searchQuery ?? '').trim().toLowerCase();

  return transactions.filter((tx) => {
    if (dateFilter && tx.transaction_date !== dateFilter) return false;
    if (typeFilter === 'income' && tx.type !== 'income') return false;
    if (typeFilter === 'expense' && tx.type !== 'expense') return false;
    if (
      typeFilter !== 'income' &&
      categoryFilter &&
      categoryFilter !== 'all' &&
      tx.category !== categoryFilter
    ) {
      return false;
    }
    if (cleanSearch) {
      const desc = String(tx.description ?? '').toLowerCase();
      const cat = String(tx.category ?? 'pemasukan').toLowerCase();
      if (!desc.includes(cleanSearch) && !cat.includes(cleanSearch)) {
        return false;
      }
    }
    return true;
  });
}
