-- ==============================================================================
-- KASARA V1.0 — Phase 4 Monthly Financial Summary RPC (BIGINT + RLS-Safe)
-- ==============================================================================
-- Purpose: Server-side PostgreSQL calculation for selected month totals.
-- Security: SECURITY INVOKER ensures PostgreSQL RLS on incomes & expenses is
--           strictly enforced for the calling authenticated user.
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.get_monthly_summary(
  p_year INTEGER,
  p_month INTEGER
)
RETURNS TABLE (
  total_income BIGINT,
  total_expense BIGINT,
  remaining_balance BIGINT
)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_start DATE;
  v_end DATE;
  v_uid UUID;
BEGIN
  v_uid := (SELECT auth.uid());
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Autentikasi diperlukan untuk membaca ringkasan bulanan.';
  END IF;

  IF p_year < 1970 OR p_year > 2100 OR p_month < 1 OR p_month > 12 THEN
    RAISE EXCEPTION 'Periode bulan tidak valid: %-%', p_year, p_month;
  END IF;

  v_start := make_date(p_year, p_month, 1);
  v_end := (v_start + INTERVAL '1 month')::DATE;

  RETURN QUERY
  WITH inc AS (
    SELECT COALESCE(SUM(i.amount), 0)::BIGINT AS total
    FROM public.incomes i
    WHERE i.user_id = v_uid
      AND i.transaction_date >= v_start
      AND i.transaction_date < v_end
  ),
  exp AS (
    SELECT COALESCE(SUM(e.amount), 0)::BIGINT AS total
    FROM public.expenses e
    WHERE e.user_id = v_uid
      AND e.transaction_date >= v_start
      AND e.transaction_date < v_end
  )
  SELECT
    inc.total AS total_income,
    exp.total AS total_expense,
    (inc.total - exp.total)::BIGINT AS remaining_balance
  FROM inc, exp;
END;
$$;

REVOKE ALL ON FUNCTION public.get_monthly_summary(INTEGER, INTEGER) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_monthly_summary(INTEGER, INTEGER) FROM anon;
GRANT EXECUTE ON FUNCTION public.get_monthly_summary(INTEGER, INTEGER) TO authenticated;
