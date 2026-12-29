export const VALID_EXPENSE_CATEGORIES = [
  'Makanan',
  'Transportasi',
  'Belanja',
  'Tagihan',
  'Kesehatan',
  'Hiburan',
  'Lainnya',
] as const;

export type ExpenseCategory = (typeof VALID_EXPENSE_CATEGORIES)[number];
export type AllowedImageMime = 'image/jpeg' | 'image/png' | 'image/webp';

export interface ParsedReceipt {
  merchant_name: string;
  total_amount: number | null;
  transaction_date: string | null;
  category: ExpenseCategory;
  confidence: 'high' | 'medium' | 'low';
}

/**
 * Verifies real image format via file header magic bytes (never trusts client MIME alone).
 */
export function detectImageMediaType(bytes: Uint8Array): AllowedImageMime | null {
  if (!bytes || bytes.length < 12) return null;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }

  // WEBP: "RIFF" .... "WEBP"
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }

  return null;
}

/**
 * Encodes large Uint8Array buffers safely to base64 in 32KB chunks
 * to avoid call-stack overflow on large mobile photos.
 */
export function uint8ArrayToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, i + chunkSize);
    parts.push(String.fromCharCode(...sub));
  }
  return btoa(parts.join(''));
}

/**
 * Computes the UTC ISO timestamp corresponding to 00:00:00 Asia/Jakarta today.
 */
export function getJakartaDayStartIso(now: Date = new Date()): string {
  const jakartaDate = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  return new Date(`${jakartaDate}T00:00:00+07:00`).toISOString();
}

export function buildClaudeReceiptPrompt(todayJakarta: string): string {
  return [
    'Anda adalah sistem ekstraksi struk belanja Indonesia untuk aplikasi keuangan KASARA.',
    'Ekstrak informasi dari gambar struk berikut dan kembalikan HANYA JSON valid tanpa markdown atau teks tambahan.',
    'Skema JSON wajib:',
    '{',
    '  "merchant_name": string (nama toko/merchant singkat, maks 120 karakter, kosong "" jika tidak terbaca),',
    '  "total_amount": integer positif Rupiah tanpa titik/koma/Rp (ambil Grand Total / Total Bayar akhir, bukan subtotal atau uang kembalian; null jika tidak terbaca),',
    `  "transaction_date": string "YYYY-MM-DD" (tanggal pada struk; null jika tidak terbaca; referensi hari ini WIB adalah ${todayJakarta}),`,
    '  "category": salah satu dari ["Makanan", "Transportasi", "Belanja", "Tagihan", "Kesehatan", "Hiburan", "Lainnya"],',
    '  "confidence": salah satu dari ["high", "medium", "low"]',
    '}',
  ].join('\n');
}

function normalizePositiveInt(value: unknown): number | null {
  if (typeof value === 'number') {
    const rounded = Math.round(value);
    return Number.isSafeInteger(rounded) && rounded > 0 ? rounded : null;
  }
  if (typeof value === 'string') {
    const digits = value.replace(/[^\d]/g, '');
    if (!digits) return null;
    const parsed = Number(digits);
    return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
  }
  return null;
}

function normalizeDate(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(trimmed)) {
    return null;
  }
  return trimmed;
}

function normalizeCategory(value: unknown): ExpenseCategory {
  if (typeof value === 'string') {
    const matched = VALID_EXPENSE_CATEGORIES.find(
      (cat) => cat.toLowerCase() === value.trim().toLowerCase()
    );
    if (matched) return matched;
  }
  return 'Lainnya';
}

/**
 * Extracts and sanitizes structured receipt JSON returned by Claude Messages API.
 */
export function parseClaudeReceiptJson(rawText: string): ParsedReceipt {
  const cleaned = String(rawText ?? '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const startIdx = cleaned.indexOf('{');
  const endIdx = cleaned.lastIndexOf('}');
  if (startIdx === -1 || endIdx === -1 || endIdx < startIdx) {
    throw new Error('Respons AI tidak mengandung JSON yang valid.');
  }

  const parsed = JSON.parse(cleaned.slice(startIdx, endIdx + 1)) as Record<string, unknown>;

  const rawMerchant = String(parsed.merchant_name ?? '').trim();
  const merchant_name = rawMerchant.slice(0, 120);
  const total_amount = normalizePositiveInt(parsed.total_amount);
  const transaction_date = normalizeDate(parsed.transaction_date);
  const category = normalizeCategory(parsed.category);
  const rawConf = String(parsed.confidence ?? 'medium').toLowerCase();
  const confidence: 'high' | 'medium' | 'low' =
    rawConf === 'high' || rawConf === 'low' ? rawConf : 'medium';

  return {
    merchant_name,
    total_amount,
    transaction_date,
    category,
    confidence,
  };
}
