import test from 'node:test';
import assert from 'node:assert/strict';
import { mapAuthError, mapDatabaseError } from '../src/lib/errors.js';
import {
  createExpense,
  createIncome,
  deleteTransaction,
  fetchMonthlySummaryRpc,
  fetchMonthlyTransactions,
} from '../src/services/transactions.js';

function createQueryMock(resolver) {
  const calls = [];
  const builder = {
    select(cols) {
      calls.push(['select', cols]);
      return builder;
    },
    insert(payload) {
      calls.push(['insert', payload]);
      return builder;
    },
    delete() {
      calls.push(['delete']);
      return builder;
    },
    eq(col, val) {
      calls.push(['eq', col, val]);
      return builder;
    },
    gte(col, val) {
      calls.push(['gte', col, val]);
      return builder;
    },
    lt(col, val) {
      calls.push(['lt', col, val]);
      return builder;
    },
    order(col, opts) {
      calls.push(['order', col, opts]);
      return builder;
    },
    single() {
      calls.push(['single']);
      return Promise.resolve(resolver(calls));
    },
    then(resolve, reject) {
      return Promise.resolve(resolver(calls)).then(resolve, reject);
    },
  };
  return builder;
}

test('errors.js: translates Supabase auth and RLS errors into Indonesian', () => {
  assert.equal(mapAuthError(new Error('Invalid login credentials')), 'Email atau password salah.');
  assert.match(mapAuthError({ message: 'Email not confirmed' }), /belum dikonfirmasi/i);
  assert.match(mapAuthError({ message: 'User already registered' }), /sudah terdaftar/i);
  assert.match(
    mapDatabaseError({ message: 'new row violates row-level security policy' }),
    /tidak memiliki izin/i
  );
});

test('transactions.js: fetchMonthlyTransactions queries exact month bounds', async () => {
  const recorded = {};
  const mockClient = {
    from(table) {
      return createQueryMock((calls) => {
        recorded[table] = calls;
        return { data: [], error: null };
      });
    },
  };

  await fetchMonthlyTransactions({
    yearMonth: '2026-12',
    userId: 'user-123',
    client: mockClient,
  });

  assert.deepEqual(recorded.incomes.find((c) => c[0] === 'gte'), ['gte', 'transaction_date', '2026-12-01']);
  assert.deepEqual(recorded.incomes.find((c) => c[0] === 'lt'), ['lt', 'transaction_date', '2027-01-01']);
  assert.deepEqual(recorded.expenses.find((c) => c[0] === 'eq'), ['eq', 'user_id', 'user-123']);
});

test('transactions.js: createIncome and createExpense validate inputs before DB call', async () => {
  let called = false;
  const mockClient = {
    from() {
      called = true;
      return createQueryMock(() => ({ data: {}, error: null }));
    },
  };

  await assert.rejects(
    createIncome({
      userId: 'u1',
      amount: 0,
      description: 'Bonus',
      transactionDate: '2026-12-30',
      client: mockClient,
    }),
    /lebih dari 0/
  );
  await assert.rejects(
    createExpense({
      userId: 'u1',
      amount: 10000,
      description: 'Test',
      category: 'KategoriSalah',
      transactionDate: '2026-12-30',
      client: mockClient,
    }),
    /Kategori pengeluaran tidak valid/
  );
  assert.equal(called, false);
});

test('transactions.js: deleteTransaction fails cleanly when 0 rows match (RLS/not found)', async () => {
  const emptyDeleteClient = {
    from() {
      return createQueryMock(() => ({ data: [], error: null }));
    },
  };

  await assert.rejects(
    deleteTransaction({
      userId: 'u1',
      type: 'expense',
      id: 'exp-other-user',
      client: emptyDeleteClient,
    }),
    /tidak ditemukan/i
  );

  const okDeleteClient = {
    from() {
      return createQueryMock(() => ({ data: [{ id: 'exp-1' }], error: null }));
    },
  };
  const deleted = await deleteTransaction({
    userId: 'u1',
    type: 'expense',
    id: 'exp-1',
    client: okDeleteClient,
  });
  assert.equal(deleted.id, 'exp-1');
});

test('transactions.js: fetchMonthlySummaryRpc parses BIGINT string totals', async () => {
  let rpcArgs = null;
  const mockClient = {
    rpc(name, params) {
      rpcArgs = { name, params };
      return Promise.resolve({
        data: [
          {
            total_income: '6500000',
            total_expense: '2250000',
            remaining_balance: '4250000',
          },
        ],
        error: null,
      });
    },
  };

  const summary = await fetchMonthlySummaryRpc({
    yearMonth: '2026-12',
    userId: 'u1',
    client: mockClient,
  });

  assert.deepEqual(rpcArgs, {
    name: 'get_monthly_summary',
    params: { p_year: 2026, p_month: 12 },
  });
  assert.deepEqual(summary, {
    totalIncome: 6500000,
    totalExpense: 2250000,
    remainingBalance: 4250000,
  });
});
