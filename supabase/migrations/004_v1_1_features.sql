-- ==============================================================================
-- KASARA V1.1 — Public Launch Features (Edit, Budgets, Display Name, Security PIN)
-- ==============================================================================
-- Features covered:
--   1. Edit transaksi (incomes & expenses UPDATE with least-privilege columns + RLS)
--   2. Target / batas budget bulanan + opsional per kategori (public.budgets + RLS)
--   3. Nama panggilan pengguna di profil (public.profiles.display_name + UPDATE RLS)
--   4. PIN keamanan 6 digit di skema terisolasi (private.user_security_pins + RPC)
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ------------------------------------------------------------------------------
-- 1. PROFILES: display_name + column-scoped UPDATE RLS
-- ------------------------------------------------------------------------------

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS display_name TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'profiles_display_name_length'
      AND conrelid = 'public.profiles'::regclass
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_display_name_length
      CHECK (display_name IS NULL OR char_length(btrim(display_name)) BETWEEN 1 AND 60);
  END IF;
END $$;

GRANT UPDATE (display_name) ON public.profiles TO authenticated;

DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = id)
  WITH CHECK ((SELECT auth.uid()) = id);

-- ------------------------------------------------------------------------------
-- 2. INCOMES & EXPENSES: Edit Transaksi (column-scoped UPDATE + RLS)
-- ------------------------------------------------------------------------------

GRANT UPDATE (amount, description, transaction_date) ON public.incomes TO authenticated;
GRANT UPDATE (description, amount, category, transaction_date) ON public.expenses TO authenticated;

DROP POLICY IF EXISTS "incomes_update_own" ON public.incomes;
CREATE POLICY "incomes_update_own"
  ON public.incomes
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "expenses_update_own" ON public.expenses;
CREATE POLICY "expenses_update_own"
  ON public.expenses
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

-- ------------------------------------------------------------------------------
-- 3. BUDGETS: Total bulanan ('ALL') & opsional per kategori (7 kategori V1)
-- ------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.budgets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  year_month TEXT NOT NULL CHECK (year_month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  category TEXT NOT NULL CHECK (
    category IN (
      'ALL',
      'Makanan',
      'Transportasi',
      'Belanja',
      'Tagihan',
      'Kesehatan',
      'Hiburan',
      'Lainnya'
    )
  ),
  limit_amount BIGINT NOT NULL CHECK (limit_amount > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT budgets_user_month_category_unique UNIQUE (user_id, year_month, category)
);

CREATE INDEX IF NOT EXISTS idx_budgets_user_month
  ON public.budgets (user_id, year_month);

ALTER TABLE public.budgets ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.budgets FROM anon;
REVOKE ALL ON public.budgets FROM authenticated;
GRANT SELECT, INSERT, DELETE ON public.budgets TO authenticated;
GRANT UPDATE (limit_amount, updated_at) ON public.budgets TO authenticated;

DROP POLICY IF EXISTS "budgets_select_own" ON public.budgets;
CREATE POLICY "budgets_select_own"
  ON public.budgets
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "budgets_insert_own" ON public.budgets;
CREATE POLICY "budgets_insert_own"
  ON public.budgets
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "budgets_update_own" ON public.budgets;
CREATE POLICY "budgets_update_own"
  ON public.budgets
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "budgets_delete_own" ON public.budgets;
CREATE POLICY "budgets_delete_own"
  ON public.budgets
  FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- ------------------------------------------------------------------------------
-- 4. SECURITY PIN (Private Schema + Hashed + Brute-Force Lockout RPCs)
-- ------------------------------------------------------------------------------

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;

CREATE TABLE IF NOT EXISTS private.user_security_pins (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  pin_hash TEXT NOT NULL,
  failed_attempts INTEGER NOT NULL DEFAULT 0 CHECK (failed_attempts >= 0),
  locked_until TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

REVOKE ALL ON TABLE private.user_security_pins FROM PUBLIC, anon, authenticated;
ALTER TABLE private.user_security_pins ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.get_security_pin_status()
RETURNS TABLE (
  has_pin BOOLEAN,
  locked_until TIMESTAMPTZ,
  remaining_attempts INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = private, public, extensions, pg_catalog
AS $$
DECLARE
  v_uid UUID;
  v_row private.user_security_pins%ROWTYPE;
  v_max_attempts CONSTANT INTEGER := 5;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Autentikasi diperlukan.';
  END IF;

  SELECT *
  INTO v_row
  FROM private.user_security_pins p
  WHERE p.user_id = v_uid;

  IF NOT FOUND THEN
    RETURN QUERY SELECT FALSE, NULL::TIMESTAMPTZ, v_max_attempts;
    RETURN;
  END IF;

  IF v_row.locked_until IS NOT NULL AND v_row.locked_until <= now() THEN
    RETURN QUERY SELECT TRUE, NULL::TIMESTAMPTZ, v_max_attempts;
    RETURN;
  END IF;

  RETURN QUERY SELECT
    TRUE,
    v_row.locked_until,
    GREATEST(0, v_max_attempts - v_row.failed_attempts);
END;
$$;

CREATE OR REPLACE FUNCTION public.set_security_pin(p_pin TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = private, public, extensions, pg_catalog
AS $$
DECLARE
  v_uid UUID;
  v_iat BIGINT;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Autentikasi diperlukan.';
  END IF;

  IF p_pin IS NULL OR p_pin !~ '^\d{6}$' THEN
    RAISE EXCEPTION 'PIN keamanan harus tepat 6 digit angka.';
  END IF;

  -- Require a recently issued session token (<= 180s after password re-verification)
  v_iat := NULLIF(auth.jwt() ->> 'iat', '')::BIGINT;
  IF v_iat IS NULL OR (EXTRACT(EPOCH FROM now())::BIGINT - v_iat) > 180 THEN
    RAISE EXCEPTION 'Verifikasi password saat ini diperlukan sebelum membuat atau mengubah PIN.';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('pin:' || v_uid::TEXT, 0));

  INSERT INTO private.user_security_pins (user_id, pin_hash, failed_attempts, locked_until, updated_at)
  VALUES (v_uid, crypt(p_pin, gen_salt('bf', 10)), 0, NULL, now())
  ON CONFLICT (user_id) DO UPDATE
    SET pin_hash = EXCLUDED.pin_hash,
        failed_attempts = 0,
        locked_until = NULL,
        updated_at = now();

  RETURN TRUE;
END;
$$;

CREATE OR REPLACE FUNCTION public.verify_security_pin(p_pin TEXT)
RETURNS TABLE (
  verified BOOLEAN,
  locked_until TIMESTAMPTZ,
  remaining_attempts INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = private, public, extensions, pg_catalog
AS $$
DECLARE
  v_uid UUID;
  v_row private.user_security_pins%ROWTYPE;
  v_max_attempts CONSTANT INTEGER := 5;
  v_next_attempts INTEGER;
  v_next_lock TIMESTAMPTZ;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Autentikasi diperlukan.';
  END IF;

  IF p_pin IS NULL OR p_pin !~ '^\d{6}$' THEN
    RAISE EXCEPTION 'PIN keamanan harus tepat 6 digit angka.';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('pin:' || v_uid::TEXT, 0));

  SELECT *
  INTO v_row
  FROM private.user_security_pins p
  WHERE p.user_id = v_uid;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'PIN keamanan belum dibuat.';
  END IF;

  IF v_row.locked_until IS NOT NULL AND v_row.locked_until > now() THEN
    RETURN QUERY SELECT FALSE, v_row.locked_until, 0;
    RETURN;
  END IF;

  IF v_row.locked_until IS NOT NULL AND v_row.locked_until <= now() THEN
    v_row.failed_attempts := 0;
  END IF;

  IF v_row.pin_hash = crypt(p_pin, v_row.pin_hash) THEN
    UPDATE private.user_security_pins
    SET failed_attempts = 0,
        locked_until = NULL,
        updated_at = now()
    WHERE user_id = v_uid;

    RETURN QUERY SELECT TRUE, NULL::TIMESTAMPTZ, v_max_attempts;
    RETURN;
  END IF;

  v_next_attempts := v_row.failed_attempts + 1;
  v_next_lock := CASE
    WHEN v_next_attempts >= v_max_attempts THEN now() + INTERVAL '15 minutes'
    ELSE NULL
  END;

  UPDATE private.user_security_pins
  SET failed_attempts = v_next_attempts,
      locked_until = v_next_lock,
      updated_at = now()
  WHERE user_id = v_uid;

  RETURN QUERY SELECT
    FALSE,
    v_next_lock,
    GREATEST(0, v_max_attempts - v_next_attempts);
END;
$$;

REVOKE ALL ON FUNCTION public.get_security_pin_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_security_pin_status() TO authenticated;

REVOKE ALL ON FUNCTION public.set_security_pin(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_security_pin(TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.verify_security_pin(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.verify_security_pin(TEXT) TO authenticated;
