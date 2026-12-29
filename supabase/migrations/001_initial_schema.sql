-- ==============================================================================
-- KASARA V1.0 — Initial Database Schema & Row Level Security (RLS)
-- ==============================================================================
-- Target: PostgreSQL (Supabase)
-- Rules :
--   1. All user financial records isolated per auth.uid() via RLS.
--   2. Nominal values stored as BIGINT (> 0), never floating point.
--   3. V1 allows SELECT, INSERT, DELETE on incomes & expenses (no UPDATE in V1).
--   4. Expense categories restricted to the 7 approved V1 categories.
--   5. receipt_scan_logs tracks server-enforced AI scanner usage quotas.
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ------------------------------------------------------------------------------
-- 1. TABLES
-- ------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.incomes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  amount BIGINT NOT NULL CHECK (amount > 0),
  description TEXT NOT NULL CHECK (char_length(btrim(description)) BETWEEN 1 AND 200),
  transaction_date DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  description TEXT NOT NULL CHECK (char_length(btrim(description)) BETWEEN 1 AND 200),
  amount BIGINT NOT NULL CHECK (amount > 0),
  category TEXT NOT NULL CHECK (
    category IN (
      'Makanan',
      'Transportasi',
      'Belanja',
      'Tagihan',
      'Kesehatan',
      'Hiburan',
      'Lainnya'
    )
  ),
  transaction_date DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Used by the scan-receipt Edge Function (via service_role) to enforce rate limits/quotas
CREATE TABLE IF NOT EXISTS public.receipt_scan_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('processing', 'success', 'failed')),
  file_size_bytes INTEGER NOT NULL CHECK (file_size_bytes > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ------------------------------------------------------------------------------
-- 2. INDEXES (Monthly queries & scan quota lookup)
-- ------------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_incomes_user_date
  ON public.incomes (user_id, transaction_date DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_expenses_user_date
  ON public.expenses (user_id, transaction_date DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_receipt_scan_logs_user_created
  ON public.receipt_scan_logs (user_id, created_at DESC);

-- ------------------------------------------------------------------------------
-- 3. PROFILE AUTO-PROVISIONING TRIGGER
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email)
  VALUES (NEW.id, COALESCE(NEW.email, ''))
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- ------------------------------------------------------------------------------
-- 4. ROW LEVEL SECURITY (RLS) & LEAST-PRIVILEGE GRANTS
-- ------------------------------------------------------------------------------

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.incomes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.receipt_scan_logs ENABLE ROW LEVEL SECURITY;

-- Ensure anon has zero direct access to user financial tables
REVOKE ALL ON public.profiles FROM anon;
REVOKE ALL ON public.incomes FROM anon;
REVOKE ALL ON public.expenses FROM anon;
REVOKE ALL ON public.receipt_scan_logs FROM anon;

-- Grant only required table permissions to authenticated role
REVOKE ALL ON public.profiles FROM authenticated;
GRANT SELECT ON public.profiles TO authenticated;

REVOKE ALL ON public.incomes FROM authenticated;
GRANT SELECT, INSERT, DELETE ON public.incomes TO authenticated;

REVOKE ALL ON public.expenses FROM authenticated;
GRANT SELECT, INSERT, DELETE ON public.expenses TO authenticated;

-- Users may read their own scan quota history; only service_role writes/updates logs
REVOKE ALL ON public.receipt_scan_logs FROM authenticated;
GRANT SELECT ON public.receipt_scan_logs TO authenticated;

-- Policies: profiles
DROP POLICY IF EXISTS "profiles_select_own" ON public.profiles;
CREATE POLICY "profiles_select_own"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = id);

-- Policies: incomes (SELECT, INSERT, DELETE only — edit out of scope V1)
DROP POLICY IF EXISTS "incomes_select_own" ON public.incomes;
CREATE POLICY "incomes_select_own"
  ON public.incomes
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "incomes_insert_own" ON public.incomes;
CREATE POLICY "incomes_insert_own"
  ON public.incomes
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "incomes_delete_own" ON public.incomes;
CREATE POLICY "incomes_delete_own"
  ON public.incomes
  FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- Policies: expenses (SELECT, INSERT, DELETE only — edit out of scope V1)
DROP POLICY IF EXISTS "expenses_select_own" ON public.expenses;
CREATE POLICY "expenses_select_own"
  ON public.expenses
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "expenses_insert_own" ON public.expenses;
CREATE POLICY "expenses_insert_own"
  ON public.expenses
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "expenses_delete_own" ON public.expenses;
CREATE POLICY "expenses_delete_own"
  ON public.expenses
  FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- Policies: receipt_scan_logs (read-only for owner; writes restricted to service_role)
DROP POLICY IF EXISTS "scan_logs_select_own" ON public.receipt_scan_logs;
CREATE POLICY "scan_logs_select_own"
  ON public.receipt_scan_logs
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);
