import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { EXPENSE_CATEGORIES } from '../src/lib/constants.js';
import { calculateMonthlySummary } from '../src/lib/finance.js';

const rootDir = process.cwd();

test('QA V1.1 scope: exact 7 expense categories, password recovery, edit, and RLS UPDATE checks', () => {
  assert.deepEqual(EXPENSE_CATEGORIES, [
    'Makanan',
    'Transportasi',
    'Belanja',
    'Tagihan',
    'Kesehatan',
    'Hiburan',
    'Lainnya',
  ]);

  const appSource = fs.readFileSync(path.join(rootDir, 'src/App.jsx'), 'utf8');
  const loginSource = fs.readFileSync(path.join(rootDir, 'src/pages/LoginPage.jsx'), 'utf8');
  const detailSource = fs.readFileSync(
    path.join(rootDir, 'src/components/transactions/TransactionDetailModal.jsx'),
    'utf8'
  );
  const sql004 = fs.readFileSync(
    path.join(rootDir, 'supabase/migrations/004_v1_1_features.sql'),
    'utf8'
  );

  assert.match(appSource, /\/forgot-password/);
  assert.match(appSource, /\/reset-password/);
  assert.match(loginSource, /Lupa password\?/);
  assert.match(detailSource, />Edit</);
  assert.match(sql004, /FOR UPDATE[\s\S]*USING[\s\S]*WITH CHECK/i);
  assert.equal(/\bREVOKE\b[^;]*\bTO\b/i.test(sql004), false);
});

test('QA calculation parity: 10 financial scenarios match manual sums without float drift', () => {
  const scenarios = [
    { incomes: [5000000, 1500000], expenses: [125000, 45000, 330000], expectedBalance: 6000000 },
    { incomes: [0], expenses: [], expectedBalance: 0 },
    { incomes: [], expenses: [150000, 50000], expectedBalance: -200000 },
    { incomes: [3000000], expenses: [3000000], expectedBalance: 0 },
    { incomes: [10000000, 2500000, 750000], expenses: [4125000, 999999], expectedBalance: 8125001 },
    { incomes: [100], expenses: [33, 33, 34], expectedBalance: 0 },
    { incomes: [2500000], expenses: [2750000], expectedBalance: -250000 },
    { incomes: [900000000000], expenses: [150000000000], expectedBalance: 750000000000 },
    { incomes: [4200000], expenses: [], expectedBalance: 4200000 },
    { incomes: [1200000, 800000], expenses: [500000, 1500000, 1], expectedBalance: -1 },
  ];

  for (const s of scenarios) {
    const incRows = s.incomes
      .filter((v) => v > 0)
      .map((amount, idx) => ({ id: `i${idx}`, amount, transaction_date: '2026-12-10' }));
    const expRows = s.expenses.map((amount, idx) => ({
      id: `e${idx}`,
      amount,
      category: 'Lainnya',
      transaction_date: '2026-12-11',
    }));

    const result = calculateMonthlySummary(incRows, expRows, '2026-12');
    assert.equal(result.remainingBalance, s.expectedBalance);
    assert.equal(Number.isFinite(result.remainingPercentage), true);
    assert.equal(Number.isNaN(result.remainingPercentage), false);
    assert.ok(result.usagePercentage >= 0 && result.usagePercentage <= 100);
  }
});
