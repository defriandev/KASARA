import { EXPENSE_CATEGORIES } from '../lib/constants.js';
import { getJakartaToday, getMonthRange, isDateInMonth } from '../lib/date.js';
import { toSafeInteger } from '../lib/finance.js';
import { isSupabaseConfigured, supabase } from '../lib/supabase.js';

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
  };
}

const previewStore = createInitialPreviewStore();

function makePreviewId(prefix) {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
}

export async function fetchMonthlyTransactions({ yearMonth, userId }) {
  if (!userId) throw new Error('Sesi pengguna tidak ditemukan.');
  const { startDate, nextMonthStartDate } = getMonthRange(yearMonth);

  if (!isSupabaseConfigured) {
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
    supabase
      .from('incomes')
      .select('id, user_id, amount, description, transaction_date, created_at')
      .eq('user_id', userId)
      .gte('transaction_date', startDate)
      .lt('transaction_date', nextMonthStartDate)
      .order('transaction_date', { ascending: false })
      .order('created_at', { ascending: false }),
    supabase
      .from('expenses')
      .select('id, user_id, description, amount, category, transaction_date, created_at')
      .eq('user_id', userId)
      .gte('transaction_date', startDate)
      .lt('transaction_date', nextMonthStartDate)
      .order('transaction_date', { ascending: false })
      .order('created_at', { ascending: false }),
  ]);

  if (incomesRes.error) throw new Error(incomesRes.error.message);
  if (expensesRes.error) throw new Error(expensesRes.error.message);

  return {
    incomes: incomesRes.data ?? [],
    expenses: expensesRes.data ?? [],
  };
}

export async function createIncome({ userId, amount, description, transactionDate }) {
  const safeAmount = toSafeInteger(amount);
  const cleanDescription = String(description ?? '').trim();

  if (!userId) throw new Error('Sesi pengguna tidak valid.');
  if (safeAmount <= 0) throw new Error('Nominal pemasukan harus lebih dari 0.');
  if (!cleanDescription) throw new Error('Keterangan pemasukan wajib diisi.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(transactionDate)) {
    throw new Error('Tanggal transaksi tidak valid.');
  }

  if (!isSupabaseConfigured) {
    const record = {
      id: makePreviewId('inc'),
      user_id: userId,
      amount: safeAmount,
      description: cleanDescription,
      transaction_date: transactionDate,
      created_at: new Date().toISOString(),
    };
    previewStore.incomes.unshift(record);
    return record;
  }

  const { data, error } = await supabase
    .from('incomes')
    .insert({
      user_id: userId,
      amount: safeAmount,
      description: cleanDescription,
      transaction_date: transactionDate,
    })
    .select('id, user_id, amount, description, transaction_date, created_at')
    .single();

  if (error) throw new Error(error.message);
  return data;
}

export async function createExpense({
  userId,
  amount,
  description,
  category,
  transactionDate,
}) {
  const safeAmount = toSafeInteger(amount);
  const cleanDescription = String(description ?? '').trim();

  if (!userId) throw new Error('Sesi pengguna tidak valid.');
  if (safeAmount <= 0) throw new Error('Nominal pengeluaran harus lebih dari 0.');
  if (!cleanDescription) throw new Error('Keterangan pengeluaran wajib diisi.');
  if (!EXPENSE_CATEGORIES.includes(category)) {
    throw new Error('Kategori pengeluaran tidak valid.');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(transactionDate)) {
    throw new Error('Tanggal transaksi tidak valid.');
  }

  if (!isSupabaseConfigured) {
    const record = {
      id: makePreviewId('exp'),
      user_id: userId,
      description: cleanDescription,
      amount: safeAmount,
      category,
      transaction_date: transactionDate,
      created_at: new Date().toISOString(),
    };
    previewStore.expenses.unshift(record);
    return record;
  }

  const { data, error } = await supabase
    .from('expenses')
    .insert({
      user_id: userId,
      description: cleanDescription,
      amount: safeAmount,
      category,
      transaction_date: transactionDate,
    })
    .select('id, user_id, description, amount, category, transaction_date, created_at')
    .single();

  if (error) throw new Error(error.message);
  return data;
}

export async function deleteTransaction({ userId, type, id }) {
  if (!userId) throw new Error('Sesi pengguna tidak valid.');
  if (!id) throw new Error('ID transaksi tidak ditemukan.');
  if (type !== 'income' && type !== 'expense') {
    throw new Error('Tipe transaksi tidak valid.');
  }

  if (!isSupabaseConfigured) {
    const targetList = type === 'income' ? 'incomes' : 'expenses';
    previewStore[targetList] = previewStore[targetList].filter(
      (item) => !(item.id === id && item.user_id === userId)
    );
    return;
  }

  const table = type === 'income' ? 'incomes' : 'expenses';
  const { error } = await supabase
    .from(table)
    .delete()
    .eq('id', id)
    .eq('user_id', userId);

  if (error) throw new Error(error.message);
}
