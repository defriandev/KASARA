import test from 'node:test';
import assert from 'node:assert/strict';
import { formatRupiah, parseRupiahInput } from '../src/lib/currency.js';
import {
  getJakartaCurrentMonth,
  getJakartaToday,
  getMonthRange,
  shiftMonth,
} from '../src/lib/date.js';
import {
  calculateMonthlySummary,
  mergeAndSortTransactions,
} from '../src/lib/finance.js';
import {
  validateAuthCredentials,
  validateTransactionInput,
} from '../src/lib/validators.js';

test('date.js: respects Asia/Jakarta timezone across UTC month rollover', () => {
  // 2026-11-30 18:00:00 UTC is already 2026-12-01 01:00:00 WIB
  const wibDec1 = new Date('2026-11-30T18:00:00Z');
  assert.equal(getJakartaToday(wibDec1), '2026-12-01');
  assert.equal(getJakartaCurrentMonth(wibDec1), '2026-12');

  // 2026-11-30 16:59:59 UTC is still 2026-11-30 23:59:59 WIB
  const wibNov30 = new Date('2026-11-30T16:59:59Z');
  assert.equal(getJakartaToday(wibNov30), '2026-11-30');
  assert.equal(getJakartaCurrentMonth(wibNov30), '2026-11');
});

test('date.js: month range and month shifting handle year boundaries', () => {
  assert.deepEqual(getMonthRange('2026-12'), {
    startDate: '2026-12-01',
    nextMonthStartDate: '2027-01-01',
  });
  assert.equal(shiftMonth('2026-01', -1), '2025-12');
  assert.equal(shiftMonth('2026-12', 1), '2027-01');
});

test('currency.js: parses integer Rupiah inputs and rejects floats/zero/negatives', () => {
  assert.equal(parseRupiahInput('50000'), 50000);
  assert.equal(parseRupiahInput('1.500.000'), 1500000);
  assert.equal(parseRupiahInput(250000), 250000);

  assert.equal(parseRupiahInput('0'), null);
  assert.equal(parseRupiahInput('-5000'), null);
  assert.equal(parseRupiahInput('50.5'), null);
  assert.equal(parseRupiahInput('50,5'), null);
  assert.equal(parseRupiahInput('abc'), null);
});

test('currency.js: formats positive, zero, and negative Rupiah cleanly', () => {
  assert.equal(formatRupiah(1500000), 'Rp 1.500.000');
  assert.equal(formatRupiah(0), 'Rp 0');
  assert.equal(formatRupiah(-250000), '-Rp 250.000');
});

test('finance.js: calculates accurate monthly summary and isolates other months', () => {
  const incomes = [
    { id: '1', amount: '5000000', transaction_date: '2026-12-01' },
    { id: '2', amount: 1500000, transaction_date: '2026-12-15' },
    { id: '3', amount: 9000000, transaction_date: '2026-11-30' },
  ];
  const expenses = [
    { id: 'a', amount: 2250000, category: 'Belanja', transaction_date: '2026-12-10' },
    { id: 'b', amount: 1000000, category: 'Tagihan', transaction_date: '2027-01-01' },
  ];

  const summary = calculateMonthlySummary(incomes, expenses, '2026-12');
  assert.equal(summary.totalIncome, 6500000);
  assert.equal(summary.totalExpense, 2250000);
  assert.equal(summary.remainingBalance, 4250000);
  assert.equal(summary.remainingPercentage, 65.4);
  assert.equal(summary.usagePercentage, 34.6);
  assert.equal(summary.isNegative, false);
  assert.equal(summary.statusTone, 'success');
});

test('finance.js: zero income never produces NaN or Infinity', () => {
  const zeroAll = calculateMonthlySummary([], [], '2026-12');
  assert.equal(zeroAll.remainingBalance, 0);
  assert.equal(zeroAll.remainingPercentage, 0);
  assert.equal(Number.isNaN(zeroAll.remainingPercentage), false);
  assert.equal(zeroAll.usagePercentage, 0);

  const zeroIncomeWithExpense = calculateMonthlySummary(
    [],
    [{ id: 'e1', amount: 100000, transaction_date: '2026-12-05' }],
    '2026-12'
  );
  assert.equal(zeroIncomeWithExpense.remainingBalance, -100000);
  assert.equal(zeroIncomeWithExpense.remainingPercentage, 0);
  assert.equal(Number.isFinite(zeroIncomeWithExpense.remainingPercentage), true);
  assert.equal(zeroIncomeWithExpense.usagePercentage, 100);
  assert.equal(zeroIncomeWithExpense.isNegative, true);
  assert.equal(zeroIncomeWithExpense.statusTone, 'danger');
});

test('finance.js: negative balance preserves exact deficit and clamps usage bar at 100%', () => {
  const deficit = calculateMonthlySummary(
    [{ id: 'i1', amount: 4000000, transaction_date: '2026-12-01' }],
    [{ id: 'e1', amount: 4250000, transaction_date: '2026-12-20' }],
    '2026-12'
  );
  assert.equal(deficit.remainingBalance, -250000);
  assert.equal(deficit.remainingPercentage, -6.3);
  assert.equal(deficit.usagePercentage, 100);
  assert.equal(deficit.isNegative, true);
  assert.equal(deficit.statusTone, 'danger');
});

test('finance.js: merges and sorts transactions newest first', () => {
  const merged = mergeAndSortTransactions(
    [{ id: 'i1', amount: 1000, transaction_date: '2026-12-01', created_at: '2026-12-01T08:00:00Z' }],
    [{ id: 'e1', amount: 500, category: 'Makanan', transaction_date: '2026-12-20', created_at: '2026-12-20T09:00:00Z' }]
  );
  assert.equal(merged[0].id, 'e1');
  assert.equal(merged[0].type, 'expense');
  assert.equal(merged[1].id, 'i1');
  assert.equal(merged[1].type, 'income');
});

test('validators.js: enforces password length and valid expense categories', () => {
  assert.ok(validateAuthCredentials({ email: 'a@b.com', password: '12345' }));
  assert.equal(validateAuthCredentials({ email: 'a@b.com', password: 'secret1' }), '');

  const invalidCat = validateTransactionInput({
    amountRaw: '50.000',
    description: 'Kopi',
    transactionDate: '2026-12-29',
    category: 'Investasi',
    requireCategory: true,
  });
  assert.ok(invalidCat.error);

  const validExp = validateTransactionInput({
    amountRaw: '50.000',
    description: 'Kopi',
    transactionDate: '2026-12-29',
    category: 'Makanan',
    requireCategory: true,
  });
  assert.equal(validExp.error, '');
  assert.equal(validExp.value.amount, 50000);
});
