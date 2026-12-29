const idrNumberFormatter = new Intl.NumberFormat('id-ID', {
  maximumFractionDigits: 0,
});

/**
 * Parses user Rupiah input into a safe positive integer (> 0), rejecting floats.
 * Accepts raw digits ("50000") or Indonesian dot-grouped integers ("50.000").
 */
export function parseRupiahInput(rawValue) {
  if (typeof rawValue === 'number') {
    return Number.isSafeInteger(rawValue) && rawValue > 0 ? rawValue : null;
  }
  if (typeof rawValue !== 'string') return null;

  const cleaned = rawValue.trim().replace(/^Rp\s*/i, '').replace(/\s+/g, '');
  if (!cleaned) return null;

  let digits = null;
  if (/^\d+$/.test(cleaned)) {
    digits = cleaned;
  } else if (/^\d{1,3}(\.\d{3})+$/.test(cleaned)) {
    digits = cleaned.replace(/\./g, '');
  } else {
    return null;
  }

  const parsed = Number(digits);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) return null;
  return parsed;
}

/**
 * Formats user typing into Indonesian thousands grouping (e.g. "1.500.000").
 */
export function formatRupiahDigitsInput(rawValue) {
  const digits = String(rawValue ?? '').replace(/\D/g, '');
  if (!digits) return '';
  const num = Number(digits);
  if (!Number.isSafeInteger(num)) return digits;
  return idrNumberFormatter.format(num);
}

/**
 * Formats an integer Rupiah amount consistently for display (supports negative values).
 */
export function formatRupiah(amount) {
  const num = typeof amount === 'string' && /^-?\d+$/.test(amount)
    ? Number(amount)
    : Number(amount);

  if (!Number.isFinite(num)) {
    return 'Rp 0';
  }

  const integerVal = Math.trunc(num);
  const absFormatted = idrNumberFormatter.format(Math.abs(integerVal));
  return integerVal < 0 ? `-Rp ${absFormatted}` : `Rp ${absFormatted}`;
}
