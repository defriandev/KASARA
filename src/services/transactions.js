import {
  ALL_BUDGET_SCOPE,
  EXPENSE_CATEGORIES,
  MAX_DESCRIPTION_LENGTH,
} from '../lib/constants.js';
import { getJakartaToday, getMonthRange, isDateInMonth, isValidCalendarDate } from '../lib/date.js';
import { mapDatabaseError } from '../lib/errors.js';
import { calculateMonthlySummary, toSafeInteger } from '../lib/finance.js';
import { supabase } from '../lib/supabase.js';

const YEAR_MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

function isMissingMigration004Schema(error) {
  const code = String(error?.code || '');
  const msg = String(error?.message || '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    msg.includes("could not find the table 'public.budgets'") ||
    msg.includes('relation "public.budgets" does not exist')
  );
}

function normalizeCommonPayload({ userId, amount, description, transactionDate, label }) {
  const safeAmount = toSafeInteger(amount);
  const cleanDescription = String(description ?? '').trim();

  if (!userId) throw new Error('Sesi pengguna tidak valid.');
  if (safeAmount <= 0) throw new Error(`Nominal ${label} harus lebih dari 0.`);
  if (!cleanDescription || cleanDescription.length > MAX_DESCRIPTION_LENGTH) {
    throw new Error(
      `Keterangan ${label} wajib diisi (maks. ${MAX_DESCRIPTION_LENGTH} karakter).`
    );
  }
  if (!isValidCalendarDate(transactionDate)) {
    throw new Error('Tanggal transaksi tidak valid.');
  }

  return {
    safeAmount,
    cleanDescription,
    cleanDate: String(transactionDate).trim(),
  };
}

// Ephemeral in-memory store used ONLY when Supabase (.env.local) is not yet configured (Phase 3 UI Preview).
// Not persisted to localStorage (offline storage is out of scope in V1).
function createInitialPreviewStore() {
  const today = getJakartaToday();
  const monthPrefix = today.slice(0, 7);
  return {
    incomes: [
      {
        id: 'preview-inc-1',
        user_id: 'preview-user',
        amount: 5000000,
        description: 'Gaji Bulanan (Contoh)',
        transaction_date: `${monthPrefix}-01`,
        created_at: `${monthPrefix}-01T08:00:00+07:00`,
      },
      {
        id: 'preview-inc-2',
        user_id: 'preview-user',
        amount: 1500000,
        description: 'Freelance (Contoh)',
        transaction_date: today,
        created_at: `${today}T09:30:00+07:00`,
      },
    ],
    expenses: [
      {
        id: 'preview-exp-1',
        user_id: 'preview-user',
        description: 'Makan Siang (Contoh)',
        amount: 45000,
        category: 'Makanan',
        transaction_date: today,
        created_at: `${today}T12:15:00+07:00`,
      },
      {
        id: 'preview-exp-2',
        user_id: 'preview-user',
        description: 'Belanja Bulanan (Contoh)',
        amount: 275000,
        category: 'Belanja',
        transaction_date: today,
        created_at: `${today}T15:40:00+07:00`,
      },
    ],
    budgets: [],
  };
}

const previewStore = createInitialPreviewStore();

function makePreviewId(prefix) {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
}

export async function fetchMonthlyTransactions({ yearMonth, userId, client = supabase }) {
  if (!userId) throw new Error('Sesi pengguna tidak ditemukan.');
  const { startDate, nextMonthStartDate } = getMonthRange(yearMonth);

  if (!client) {
    return {
      incomes: previewStore.incomes.filter(
        (item) => item.user_id === userId && isDateInMonth(item.transaction_date, yearMonth)
      ),
      expenses: previewStore.expenses.filter(
        (item) => item.user_id === userId && isDateInMonth(item.transaction_date, yearMonth)
      ),
    };
  }

  const [incomesRes, expensesRes] = await Promise.all([
    client
      .from('incomes')
      .select('id, user_id, amount, description, transaction_date, created_at')
      .eq('user_id', userId)
      .gte('transaction_date', startDate)
      .lt('transaction_date', nextMonthStartDate)
      .order('transaction_date', { ascending: false })
      .order('created_at', { ascending: false }),
    client
      .from('expenses')
      .select('id, user_id, description, amount, category, transaction_date, created_at')
      .eq('user_id', userId)
      .gte('transaction_date', startDate)
      .lt('transaction_date', nextMonthStartDate)
      .order('transaction_date', { ascending: false })
      .order('created_at', { ascending: false }),
  ]);

  if (incomesRes.error) throw new Error(mapDatabaseError(incomesRes.error));
  if (expensesRes.error) throw new Error(mapDatabaseError(expensesRes.error));

  return {
    incomes: incomesRes.data ?? [],
    expenses: expensesRes.data ?? [],
  };
}

export async function fetchMonthlySummaryRpc({ yearMonth, userId, client = supabase }) {
  const [yearStr, monthStr] = String(yearMonth || '').split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    throw new Error(`Format bulan tidak valid: ${yearMonth}`);
  }

  if (!client) {
    const { incomes, expenses } = await fetchMonthlyTransactions({ yearMonth, userId, client: null });
    const summary = calculateMonthlySummary(incomes, expenses, yearMonth);
    return {
      totalIncome: summary.totalIncome,
      totalExpense: summary.totalExpense,
      remainingBalance: summary.remainingBalance,
    };
  }

  const { data, error } = await client.rpc('get_monthly_summary', {
    p_year: year,
    p_month: month,
  });

  if (error) throw new Error(mapDatabaseError(error));
  const row = Array.isArray(data) ? data[0] : data;

  return {
    totalIncome: toSafeInteger(row?.total_income),
    totalExpense: toSafeInteger(row?.total_expense),
    remainingBalance: toSafeInteger(row?.remaining_balance),
  };
}

export async function createIncome({
  userId,
  amount,
  description,
  transactionDate,
  client = supabase,
}) {
  const { safeAmount, cleanDescription, cleanDate } = normalizeCommonPayload({
    userId,
    amount,
    description,
    transactionDate,
    label: 'pemasukan',
  });

  if (!client) {
    const record = {
      id: makePreviewId('inc'),
      user_id: userId,
      amount: safeAmount,
      description: cleanDescription,
      transaction_date: cleanDate,
      created_at: new Date().toISOString(),
    };
    previewStore.incomes.unshift(record);
    return record;
  }

  const { data, error } = await client
    .from('incomes')
    .insert({
      user_id: userId,
      amount: safeAmount,
      description: cleanDescription,
      transaction_date: cleanDate,
    })
    .select('id, user_id, amount, description, transaction_date, created_at')
    .single();

  if (error) throw new Error(mapDatabaseError(error));
  return data;
}

export async function createExpense({
  userId,
  amount,
  description,
  category,
  transactionDate,
  client = supabase,
}) {
  const { safeAmount, cleanDescription, cleanDate } = normalizeCommonPayload({
    userId,
    amount,
    description,
    transactionDate,
    label: 'pengeluaran',
  });
  if (!EXPENSE_CATEGORIES.includes(category)) {
    throw new Error('Kategori pengeluaran tidak valid.');
  }

  if (!client) {
    const record = {
      id: makePreviewId('exp'),
      user_id: userId,
      description: cleanDescription,
      amount: safeAmount,
      category,
      transaction_date: cleanDate,
      created_at: new Date().toISOString(),
    };
    previewStore.expenses.unshift(record);
    return record;
  }

  const { data, error } = await client
    .from('expenses')
    .insert({
      user_id: userId,
      description: cleanDescription,
      amount: safeAmount,
      category,
      transaction_date: cleanDate,
    })
    .select('id, user_id, description, amount, category, transaction_date, created_at')
    .single();

  if (error) throw new Error(mapDatabaseError(error));
  return data;
}

export async function updateTransaction({
  userId,
  type,
  id,
  amount,
  description,
  category,
  transactionDate,
  client = supabase,
}) {
  if (!id) throw new Error('ID transaksi tidak ditemukan.');
  if (type !== 'income' && type !== 'expense') {
    throw new Error('Tipe transaksi tidak valid.');
  }

  const isExpense = type === 'expense';
  const { safeAmount, cleanDescription, cleanDate } = normalizeCommonPayload({
    userId,
    amount,
    description,
    transactionDate,
    label: isExpense ? 'pengeluaran' : 'pemasukan',
  });

  if (isExpense && !EXPENSE_CATEGORIES.includes(category)) {
    throw new Error('Kategori pengeluaran tidak valid.');
  }

  if (!client) {
    const list = isExpense ? previewStore.expenses : previewStore.incomes;
    const idx = list.findIndex((item) => item.id === id && item.user_id === userId);
    if (idx === -1) {
      throw new Error('Transaksi tidak ditemukan atau Anda tidak memiliki akses.');
    }
    const updated = {
      ...list[idx],
      amount: safeAmount,
      description: cleanDescription,
      transaction_date: cleanDate,
      ...(isExpense ? { category } : {}),
    };
    list[idx] = updated;
    return updated;
  }

  const table = isExpense ? 'expenses' : 'incomes';
  const patch = isExpense
    ? {
        description: cleanDescription,
        amount: safeAmount,
        category,
        transaction_date: cleanDate,
      }
    : {
        amount: safeAmount,
        description: cleanDescription,
        transaction_date: cleanDate,
      };
  const selectCols = isExpense
    ? 'id, user_id, description, amount, category, transaction_date, created_at'
    : 'id, user_id, amount, description, transaction_date, created_at';

  const { data, error } = await client
    .from(table)
    .update(patch)
    .eq('id', id)
    .eq('user_id', userId)
    .select(selectCols);

  if (error) throw new Error(mapDatabaseError(error));
  if (!data || data.length === 0) {
    throw new Error('Transaksi tidak ditemukan atau Anda tidak memiliki akses.');
  }
  return data[0];
}

export async function deleteTransaction({ userId, type, id, client = supabase }) {
  if (!userId) throw new Error('Sesi pengguna tidak valid.');
  if (!id) throw new Error('ID transaksi tidak ditemukan.');
  if (type !== 'income' && type !== 'expense') {
    throw new Error('Tipe transaksi tidak valid.');
  }

  if (!client) {
    const targetList = type === 'income' ? 'incomes' : 'expenses';
    const beforeLen = previewStore[targetList].length;
    previewStore[targetList] = previewStore[targetList].filter(
      (item) => !(item.id === id && item.user_id === userId)
    );
    if (previewStore[targetList].length === beforeLen) {
      throw new Error('Transaksi tidak ditemukan atau Anda tidak memiliki akses.');
    }
    return { id };
  }

  const table = type === 'income' ? 'incomes' : 'expenses';
  const { data, error } = await client
    .from(table)
    .delete()
    .eq('id', id)
    .eq('user_id', userId)
    .select('id');

  if (error) throw new Error(mapDatabaseError(error));
  if (!data || data.length === 0) {
    throw new Error('Transaksi tidak ditemukan atau Anda tidak memiliki akses.');
  }
  return data[0];
}

export async function fetchMonthlyBudgets({ yearMonth, userId, client = supabase }) {
  if (!userId) throw new Error('Sesi pengguna tidak ditemukan.');
  if (!YEAR_MONTH_PATTERN.test(String(yearMonth || ''))) {
    throw new Error(`Format bulan tidak valid: ${yearMonth}`);
  }

  if (!client) {
    return previewStore.budgets.filter(
      (item) => item.user_id === userId && item.year_month === yearMonth
    );
  }

  const { data, error } = await client
    .from('budgets')
    .select('id, user_id, year_month, category, limit_amount, created_at, updated_at')
    .eq('user_id', userId)
    .eq('year_month', yearMonth);

  if (error) {
    if (isMissingMigration004Schema(error)) {
      return [];
    }
    throw new Error(mapDatabaseError(error));
  }
  return data ?? [];
}

export async function saveMonthlyBudget({
  userId,
  yearMonth,
  category = ALL_BUDGET_SCOPE,
  limitAmount,
  client = supabase,
}) {
  if (!userId) throw new Error('Sesi pengguna tidak valid.');
  if (!YEAR_MONTH_PATTERN.test(String(yearMonth || ''))) {
    throw new Error('Periode bulan budget tidak valid.');
  }
  if (category !== ALL_BUDGET_SCOPE && !EXPENSE_CATEGORIES.includes(category)) {
    throw new Error('Kategori budget tidak valid.');
  }
  const safeLimit = toSafeInteger(limitAmount);
  if (safeLimit <= 0) {
    throw new Error('Batas budget harus lebih dari 0.');
  }

  if (!client) {
    const existingIdx = previewStore.budgets.findIndex(
      (item) =>
        item.user_id === userId && item.year_month === yearMonth && item.category === category
    );
    const nowIso = new Date().toISOString();
    if (existingIdx !== -1) {
      previewStore.budgets[existingIdx] = {
        ...previewStore.budgets[existingIdx],
        limit_amount: safeLimit,
        updated_at: nowIso,
      };
      return previewStore.budgets[existingIdx];
    }
    const created = {
      id: makePreviewId('bdg'),
      user_id: userId,
      year_month: yearMonth,
      category,
      limit_amount: safeLimit,
      created_at: nowIso,
      updated_at: nowIso,
    };
    previewStore.budgets.push(created);
    return created;
  }

  const { data: existing, error: lookupError } = await client
    .from('budgets')
    .select('id')
    .eq('user_id', userId)
    .eq('year_month', yearMonth)
    .eq('category', category)
    .maybeSingle();

  if (lookupError) throw new Error(mapDatabaseError(lookupError));

  if (existing?.id) {
    const { data, error } = await client
      .from('budgets')
      .update({
        limit_amount: safeLimit,
        updated_at: new Date().toISOString(),
      })
      .eq('id', existing.id)
      .eq('user_id', userId)
      .select('id, user_id, year_month, category, limit_amount, created_at, updated_at')
      .single();

    if (error) throw new Error(mapDatabaseError(error));
    return data;
  }

  const { data, error } = await client
    .from('budgets')
    .insert({
      user_id: userId,
      year_month: yearMonth,
      category,
      limit_amount: safeLimit,
    })
    .select('id, user_id, year_month, category, limit_amount, created_at, updated_at')
    .single();

  if (error) throw new Error(mapDatabaseError(error));
  return data;
}

export async function deleteMonthlyBudget({ userId, id, client = supabase }) {
  if (!userId) throw new Error('Sesi pengguna tidak valid.');
  if (!id) throw new Error('ID budget tidak ditemukan.');

  if (!client) {
    const beforeLen = previewStore.budgets.length;
    previewStore.budgets = previewStore.budgets.filter(
      (item) => !(item.id === id && item.user_id === userId)
    );
    if (previewStore.budgets.length === beforeLen) {
      throw new Error('Target budget tidak ditemukan atau Anda tidak memiliki akses.');
    }
    return { id };
  }

  const { data, error } = await client
    .from('budgets')
    .delete()
    .eq('id', id)
    .eq('user_id', userId)
    .select('id');

  if (error) throw new Error(mapDatabaseError(error));
  if (!data || data.length === 0) {
    throw new Error('Target budget tidak ditemukan atau Anda tidak memiliki akses.');
  }
  return data[0];
}
