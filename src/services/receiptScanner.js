import { getJakartaToday } from '../lib/date.js';
import { mapDatabaseError } from '../lib/errors.js';
import { normalizeExtractedReceipt, prepareReceiptUpload } from '../lib/receipt.js';
import { supabase } from '../lib/supabase.js';

export const DEFAULT_SCAN_DAILY_LIMIT = 10;
const SCAN_REQUEST_TIMEOUT_MS = 100_000;

export function getJakartaDayStartIso(now = new Date()) {
  const today = getJakartaToday(now);
  return new Date(`${today}T00:00:00+07:00`).toISOString();
}

export async function fetchRemainingScanQuota({
  userId,
  dailyLimit = DEFAULT_SCAN_DAILY_LIMIT,
  client = supabase,
}) {
  if (!userId) {
    return { used: 0, limit: dailyLimit, remaining: dailyLimit };
  }

  if (!client) {
    return { used: 0, limit: dailyLimit, remaining: dailyLimit, isPreview: true };
  }

  const dayStartIso = getJakartaDayStartIso();
  const { count, error } = await client
    .from('receipt_scan_logs')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .in('status', ['processing', 'success'])
    .gte('created_at', dayStartIso);

  if (error) {
    throw new Error(mapDatabaseError(error));
  }

  const used = count ?? 0;
  return {
    used,
    limit: dailyLimit,
    remaining: Math.max(0, dailyLimit - used),
  };
}

async function extractFunctionErrorMessage(error) {
  const causeName = error?.context?.name || error?.name || '';
  if (causeName === 'AbortError' || causeName === 'TimeoutError') {
    console.error('[receiptScanner] Edge Function request timed out', error);
    return 'Pemindaian melebihi batas waktu. Pastikan koneksi stabil lalu coba lagi atau catat manual.';
  }
  try {
    if (error?.context && typeof error.context.json === 'function') {
      const payload = await error.context.json();
      if (payload?.error) return String(payload.error);
    }
  } catch (parseErr) {
    console.error('[receiptScanner] Failed to parse Edge Function error body', parseErr);
  }
  console.error('[receiptScanner] Edge Function invocation error', error);
  return 'Gagal memproses pemindaian struk. Silakan coba lagi atau catat manual.';
}

/**
 * Uploads receipt image transiently to the scan-receipt Supabase Edge Function
 * and normalizes the extracted fields for mandatory user review before saving.
 */
export async function scanReceiptImage({ file, client = supabase }) {
  if (!client) {
    throw new Error(
      'AI Receipt Scanner membutuhkan koneksi Supabase Edge Function (scan-receipt) dan Claude API key.'
    );
  }

  const { uploadFile } = await prepareReceiptUpload(file);
  const formData = new FormData();
  formData.append('receipt', uploadFile);

  const { data, error } = await client.functions.invoke('scan-receipt', {
    body: formData,
    timeout: SCAN_REQUEST_TIMEOUT_MS,
  });

  if (error) {
    const detailedMessage = await extractFunctionErrorMessage(error);
    throw new Error(detailedMessage);
  }

  if (!data?.extracted) {
    throw new Error('Server AI tidak mengembalikan hasil ekstraksi struk.');
  }

  return {
    extracted: normalizeExtractedReceipt(data.extracted),
    quota: data.quota ?? null,
  };
}
