-- ==============================================================================
-- KASARA V1.0 — Migration 003: Atomic Receipt Scan Quota Claim RPC
-- ==============================================================================
-- Purpose:
--   Atomically enforce daily receipt scan quotas per user using a transaction-
--   scoped PostgreSQL advisory lock so concurrent requests cannot bypass limits.
-- Limits (Asia/Jakarta calendar day):
--   - Max 10 active/successful scans ('processing', 'success') per day.
--   - Max 20 total attempts ('processing', 'success', 'failed') per day.
-- Security:
--   Executable ONLY by service_role (Edge Function). Revoked from PUBLIC, anon,
--   and authenticated so clients cannot probe or forge user scan claims.
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.claim_receipt_scan(
  p_user_id UUID,
  p_file_size_bytes INTEGER,
  p_daily_active_limit INTEGER DEFAULT 10,
  p_daily_total_limit INTEGER DEFAULT 20
)
RETURNS TABLE (
  allowed BOOLEAN,
  reason TEXT,
  log_id UUID,
  active_used INTEGER,
  total_used INTEGER,
  active_limit INTEGER,
  total_limit INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_jakarta_day_start TIMESTAMPTZ;
  v_jakarta_day_end TIMESTAMPTZ;
  v_active_count INTEGER;
  v_total_count INTEGER;
  v_new_log_id UUID;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'user_id wajib diisi';
  END IF;

  IF p_file_size_bytes IS NULL OR p_file_size_bytes <= 0 THEN
    RAISE EXCEPTION 'file_size_bytes harus lebih dari 0';
  END IF;

  -- Serialize concurrent scan claims for this user for the duration of this transaction
  PERFORM pg_advisory_xact_lock(hashtextextended(p_user_id::TEXT, 0));

  v_jakarta_day_start := date_trunc('day', now() AT TIME ZONE 'Asia/Jakarta') AT TIME ZONE 'Asia/Jakarta';
  v_jakarta_day_end := v_jakarta_day_start + INTERVAL '1 day';

  SELECT
    COALESCE(COUNT(*) FILTER (WHERE r.status IN ('processing', 'success')), 0)::INTEGER,
    COALESCE(COUNT(*), 0)::INTEGER
  INTO v_active_count, v_total_count
  FROM public.receipt_scan_logs r
  WHERE r.user_id = p_user_id
    AND r.created_at >= v_jakarta_day_start
    AND r.created_at < v_jakarta_day_end;

  IF v_total_count >= p_daily_total_limit THEN
    RETURN QUERY SELECT
      FALSE,
      'total_limit_exceeded'::TEXT,
      NULL::UUID,
      v_active_count,
      v_total_count,
      p_daily_active_limit,
      p_daily_total_limit;
    RETURN;
  END IF;

  IF v_active_count >= p_daily_active_limit THEN
    RETURN QUERY SELECT
      FALSE,
      'active_limit_exceeded'::TEXT,
      NULL::UUID,
      v_active_count,
      v_total_count,
      p_daily_active_limit,
      p_daily_total_limit;
    RETURN;
  END IF;

  INSERT INTO public.receipt_scan_logs (user_id, status, file_size_bytes)
  VALUES (p_user_id, 'processing', p_file_size_bytes)
  RETURNING id INTO v_new_log_id;

  RETURN QUERY SELECT
    TRUE,
    'ok'::TEXT,
    v_new_log_id,
    v_active_count + 1,
    v_total_count + 1,
    p_daily_active_limit,
    p_daily_total_limit;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_receipt_scan(UUID, INTEGER, INTEGER, INTEGER) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.claim_receipt_scan(UUID, INTEGER, INTEGER, INTEGER) FROM anon;
REVOKE ALL ON FUNCTION public.claim_receipt_scan(UUID, INTEGER, INTEGER, INTEGER) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.claim_receipt_scan(UUID, INTEGER, INTEGER, INTEGER) TO service_role;
