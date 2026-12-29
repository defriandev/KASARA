const idrNumberFormatter = new Intl.NumberFormat('id-ID', {
  maximumFractionDigits: 0,
});

/**
 * Parses Rupiah input into a safe positive integer (> 0).
 * Accepts: 45000, "45000", "45.000", "Rp 45.000", "45.000,00", "Rp 45.000,00", "45000,00".
 * Rejects ambiguous, zero, negative, or non-integer formats (e.g. "45,000", "45.00", "45.5") -> null.
 */
export function parseRupiahInput(rawValue) {
  if (typeof rawValue === 'number') {
    return Number.isSafeInteger(rawValue) && rawValue > 0 ? rawValue : null;
  }
  if (typeof rawValue !== 'string') return null;

  const trimmed = rawValue.trim();
  if (!trimmed) return null;

  const withoutPrefix = trimmed.replace(/^(?:Rp\.?|IDR)\s*/i, '');
  if (!withoutPrefix) return null;

  const withoutZeroCents = withoutPrefix.replace(/,00$/, '');
  if (!withoutZeroCents) return null;

  let digits = null;
  if (/^[1-9]\d*$/.test(withoutZeroCents)) {
    digits = withoutZeroCents;
  } else if (/^[1-9]\d{0,2}(\.\d{3})+$/.test(withoutZeroCents)) {
    digits = withoutZeroCents.replace(/\./g, '');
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
