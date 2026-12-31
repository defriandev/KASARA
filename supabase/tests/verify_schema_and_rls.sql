-- ==============================================================================
-- KASARA V1.0 — Verification Script (Run manually inside a ROLLBACK transaction)
-- ==============================================================================
-- Purpose: Verify constraints, RLS isolation across two simulated users,
--          monthly boundary calculation rules, and get_monthly_summary RPC
--          after running 001_initial_schema.sql and 002_monthly_summary_rpc.sql.
-- NOTE   : Run in Supabase SQL Editor only on dev/staging. Wrapped in ROLLBACK.
-- ==============================================================================

BEGIN;

-- 1. Create two dummy auth users (simulates Supabase Auth signup)
INSERT INTO auth.users (id, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data, aud, role)
VALUES
  ('11111111-1111-1111-1111-111111111111', 'user_a@example.com', 'hash', now(), now(), now(), '{}', '{}', 'authenticated', 'authenticated'),
  ('22222222-2222-2222-2222-222222222222', 'user_b@example.com', 'hash', now(), now(), now(), '{}', '{}', 'authenticated', 'authenticated')
ON CONFLICT (id) DO NOTHING;

-- Verify profile trigger created both profiles
SELECT id, email FROM public.profiles
WHERE id IN ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222');

-- 2. Simulate User A inserting December & November transactions
SET LOCAL role = authenticated;
SELECT set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);

INSERT INTO public.incomes (user_id, amount, description, transaction_date)
VALUES
  ('11111111-1111-1111-1111-111111111111', 5000000, 'Gaji Desember', '2026-12-01'),
  ('11111111-1111-1111-1111-111111111111', 1500000, 'Freelance', '2026-12-15'),
  ('11111111-1111-1111-1111-111111111111', 4000000, 'Gaji November', '2026-11-30');

INSERT INTO public.expenses (user_id, description, amount, category, transaction_date)
VALUES
  ('11111111-1111-1111-1111-111111111111', 'Makan Siang', 45000, 'Makanan', '2026-12-20'),
  ('11111111-1111-1111-1111-111111111111', 'Listrik Nov', 300000, 'Tagihan', '2026-11-28');

-- Expected for User A December 2026: total_income=6500000, total_expense=45000, remaining_balance=6455000
SELECT * FROM public.get_monthly_summary(2026, 12);

-- 3. Switch to User B and verify isolation (MUST return 0 rows and 0 totals!)
SELECT set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', true);

SELECT COUNT(*) AS user_b_visible_incomes_of_a FROM public.incomes;
SELECT COUNT(*) AS user_b_visible_expenses_of_a FROM public.expenses;
SELECT * FROM public.get_monthly_summary(2026, 12);

-- Expected: 0 rows deleted when User B tries to delete User A's records
DELETE FROM public.expenses WHERE description = 'Makan Siang';

-- 4. Verify V1.1 UPDATE isolation & budgets isolation
UPDATE public.expenses SET amount = 1 WHERE description = 'Makan Siang';
SELECT COUNT(*) AS user_b_visible_budgets FROM public.budgets;

-- 5. Verify User A can update own record and own budget
SELECT set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);
UPDATE public.profiles SET display_name = 'Pengguna A' WHERE id = '11111111-1111-1111-1111-111111111111';
INSERT INTO public.budgets (user_id, year_month, category, limit_amount)
VALUES ('11111111-1111-1111-1111-111111111111', '2026-12', 'ALL', 3000000);

SELECT set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', true);
UPDATE public.budgets SET limit_amount = 9999999;

ROLLBACK;
