import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTransactionsCsv, sanitizeCsvCell } from '../src/lib/exportCsv.js';
import {
  calculateBudgetProgress,
  calculateCategoryBreakdown,
  filterTransactions,
} from '../src/lib/finance.js';
import {
  validateBudgetLimit,
  validateDisplayName,
  validateSecurityPin,
} from '../src/lib/validators.js';
import {
  setupSecurityPinWithPassword,
  updateProfileDisplayName,
  verifySecurityPin,
} from '../src/services/securityPin.js';
import {
  deleteMonthlyBudget,
  saveMonthlyBudget,
  updateTransaction,
} from '../src/services/transactions.js';

test('finance.js: calculateCategoryBreakdown aggregates integer expenses accurately per month', () => {
  const expenses = [
    { id: '1', amount: 150000, category: 'Makanan', transaction_date: '2026-12-05' },
    { id: '2', amount: 50000, category: 'Makanan', transaction_date: '2026-12-10' },
    { id: '3', amount: 300000, category: 'Belanja', transaction_date: '2026-12-12' },
    { id: '4', amount: 900000, category: 'Tagihan', transaction_date: '2026-11-30' },
  ];

  const breakdown = calculateCategoryBreakdown(expenses, '2026-12');
  assert.equal(breakdown.totalExpense, 500000);
  assert.deepEqual(breakdown.categories, [
    { category: 'Belanja', total: 300000, count: 1, percentage: 60 },
    { category: 'Makanan', total: 200000, count: 2, percentage: 40 },
  ]);

  const emptyBreakdown = calculateCategoryBreakdown([], '2026-12');
  assert.equal(emptyBreakdown.totalExpense, 0);
  assert.deepEqual(emptyBreakdown.categories, []);
});

test('finance.js: calculateBudgetProgress computes overall ALL and per-category status tones', () => {
  const budgets = [
    { id: 'b1', year_month: '2026-12', category: 'ALL', limit_amount: 1000000 },
    { id: 'b2', year_month: '2026-12', category: 'Makanan', limit_amount: 300000 },
    { id: 'b3', year_month: '2026-12', category: 'Belanja', limit_amount: 200000 },
    { id: 'b4', year_month: '2026-11', category: 'ALL', limit_amount: 500000 },
  ];
  const expenses = [
    { id: 'e1', amount: 250000, category: 'Makanan', transaction_date: '2026-12-03' },
    { id: 'e2', amount: 250000, category: 'Belanja', transaction_date: '2026-12-04' },
    { id: 'e3', amount: 100000, category: 'Transportasi', transaction_date: '2026-12-05' },
  ];

  const progress = calculateBudgetProgress({ budgets, expenses, yearMonth: '2026-12' });
  assert.equal(progress.overall.spentAmount, 600000);
  assert.equal(progress.overall.remainingAmount, 400000);
  assert.equal(progress.overall.statusTone, 'success');

  const food = progress.categories.find((c) => c.category === 'Makanan');
  assert.equal(food.spentAmount, 250000);
  assert.equal(food.statusTone, 'warning'); // 83.3% >= 75%

  const shopping = progress.categories.find((c) => c.category === 'Belanja');
  assert.equal(shopping.spentAmount, 250000);
  assert.equal(shopping.isExceeded, true);
  assert.equal(shopping.remainingAmount, -50000);
  assert.equal(shopping.statusTone, 'danger');
});

test('finance.js: filterTransactions combines date, type, category, and search query', () => {
  const txs = [
    { id: '1', type: 'income', description: 'Gaji Bulan Ini', category: null, transaction_date: '2026-12-01' },
    { id: '2', type: 'expense', description: 'Alfamart Kemang', category: 'Belanja', transaction_date: '2026-12-10' },
    { id: '3', type: 'expense', description: 'Warteg Sederhana', category: 'Makanan', transaction_date: '2026-12-10' },
    { id: '4', type: 'expense', description: 'Alfamart Tebet', category: 'Belanja', transaction_date: '2026-12-12' },
  ];

  assert.equal(filterTransactions(txs, { typeFilter: 'income' }).length, 1);
  assert.equal(filterTransactions(txs, { typeFilter: 'expense', categoryFilter: 'Belanja' }).length, 2);
  assert.equal(
    filterTransactions(txs, { dateFilter: '2026-12-10', searchQuery: 'alfamart' }).length,
    1
  );
  assert.equal(filterTransactions(txs, { searchQuery: 'warteg' })[0].id, '3');
});

test('exportCsv.js: emits UTF-8 BOM, quotes special chars, and neutralizes formula injection', () => {
  assert.equal(sanitizeCsvCell('=CMD()'), "'=CMD()");
  assert.equal(sanitizeCsvCell(' +1+2'), "' +1+2");
  assert.equal(sanitizeCsvCell('-SUM(A1)'), "'-SUM(A1)");
  assert.equal(sanitizeCsvCell('@IMPORT'), "'@IMPORT");
  assert.equal(sanitizeCsvCell('Kopi, Susu'), '"Kopi, Susu"');
  assert.equal(sanitizeCsvCell(45000, { numeric: true }), '45000');

  const csv = buildTransactionsCsv([
    {
      type: 'expense',
      transaction_date: '2026-12-30',
      category: 'Makanan',
      description: '=SUM(A1), Kopi',
      amount: 35000,
    },
  ]);

  assert.ok(csv.startsWith('\uFEFFTanggal,Tipe,Kategori,Keterangan,Nominal (IDR)\r\n'));
  assert.ok(csv.includes('2026-12-30,Pengeluaran,Makanan,"\'=SUM(A1), Kopi",35000'));
});

test('validators.js: validates display name, budget limit, and 6-digit security PIN', () => {
  assert.deepEqual(validateDisplayName('   '), { error: '', value: null });
  assert.deepEqual(validateDisplayName('  Defrian  '), { error: '', value: 'Defrian' });
  assert.match(validateDisplayName('a'.repeat(61)).error, /maksimal 60/);

  assert.deepEqual(validateBudgetLimit('1.500.000'), { error: '', value: 1500000 });
  assert.match(validateBudgetLimit('0').error, /lebih dari 0/);

  assert.match(validateSecurityPin({ pin: '12345' }), /tepat 6 digit/);
  assert.match(validateSecurityPin({ pin: '12ab56' }), /tepat 6 digit/);
  assert.match(
    validateSecurityPin({ pin: '123456', confirmPin: '654321', requireConfirm: true }),
    /tidak cocok/
  );
  assert.equal(
    validateSecurityPin({ pin: '123456', confirmPin: '123456', requireConfirm: true }),
    ''
  );
});

test('transactions.js: updateTransaction & budgets service enforce validation and RLS scoping', async () => {
  let lastUpdatePatch = null;
  const mockClient = {
    from(table) {
      let mode = 'select';
      const state = {};
      const chain = {
        select() {
          return chain;
        },
        update(patch) {
          mode = 'update';
          lastUpdatePatch = { table, patch };
          return chain;
        },
        insert(payload) {
          mode = 'insert';
          state.payload = payload;
          return chain;
        },
        delete() {
          mode = 'delete';
          return chain;
        },
        eq() {
          return chain;
        },
        maybeSingle() {
          return Promise.resolve({ data: null, error: null });
        },
        single() {
          return Promise.resolve({
            data: { id: 'row-1', ...(state.payload || {}) },
            error: null,
          });
        },
        then(resolve, reject) {
          if (mode === 'update') {
            return Promise.resolve({
              data: [{ id: 'tx-1', ...lastUpdatePatch.patch }],
              error: null,
            }).then(resolve, reject);
          }
          if (mode === 'delete') {
            return Promise.resolve({ data: [{ id: 'b-1' }], error: null }).then(resolve, reject);
          }
          return Promise.resolve({ data: [], error: null }).then(resolve, reject);
        },
      };
      return chain;
    },
  };

  const updated = await updateTransaction({
    userId: 'user-1',
    type: 'expense',
    id: 'tx-1',
    amount: 42000,
    description: 'Bakso Malang',
    category: 'Makanan',
    transactionDate: '2026-12-30',
    client: mockClient,
  });
  assert.equal(updated.amount, 42000);
  assert.equal(lastUpdatePatch.table, 'expenses');

  await assert.rejects(
    updateTransaction({
      userId: 'user-1',
      type: 'expense',
      id: 'tx-1',
      amount: 42000,
      description: 'Test',
      category: 'Makanan',
      transactionDate: '2026-02-31',
      client: mockClient,
    }),
    /Tanggal transaksi tidak valid/
  );

  const savedBudget = await saveMonthlyBudget({
    userId: 'user-1',
    yearMonth: '2026-12',
    category: 'ALL',
    limitAmount: 3500000,
    client: mockClient,
  });
  assert.equal(savedBudget.limit_amount, 3500000);

  const deletedBudget = await deleteMonthlyBudget({
    userId: 'user-1',
    id: 'b-1',
    client: mockClient,
  });
  assert.equal(deletedBudget.id, 'b-1');
});

test('securityPin.js: enforces password confirmation before setting PIN and verifies PIN RPCs', async () => {
  const wrongPassClient = {
    auth: {
      async signInWithPassword() {
        return { error: { message: 'Invalid login credentials' } };
      },
    },
  };

  await assert.rejects(
    setupSecurityPinWithPassword({
      email: 'user@example.com',
      currentPassword: 'wrongpass',
      pin: '123456',
      client: wrongPassClient,
    }),
    /Password saat ini salah/
  );

  let rpcCalls = [];
  const okClient = {
    auth: {
      async signInWithPassword() {
        return { data: { session: {} }, error: null };
      },
    },
    async rpc(fn, args) {
      rpcCalls.push([fn, args]);
      if (fn === 'verify_security_pin') {
        return {
          data: [{ verified: args.p_pin === '123456', locked_until: null, remaining_attempts: 4 }],
          error: null,
        };
      }
      return { data: true, error: null };
    },
    from() {
      const chain = {
        update: () => chain,
        eq: () => chain,
        select: () => chain,
        single: () =>
          Promise.resolve({
            data: { id: 'u1', email: 'u@example.com', display_name: 'Budi' },
            error: null,
          }),
      };
      return chain;
    },
  };

  await setupSecurityPinWithPassword({
    email: 'u@example.com',
    currentPassword: 'secret1',
    pin: '123456',
    client: okClient,
  });
  assert.deepEqual(rpcCalls[0], ['set_security_pin', { p_pin: '123456' }]);

  const okVerify = await verifySecurityPin({ pin: '123456', client: okClient });
  assert.equal(okVerify.verified, true);

  await assert.rejects(
    verifySecurityPin({ pin: '000000', client: okClient }),
    /Sisa percobaan: 4/
  );

  const profile = await updateProfileDisplayName({
    userId: 'u1',
    displayName: 'Budi',
    client: okClient,
  });
  assert.equal(profile.display_name, 'Budi');
});
