import {
  EXPENSE_CATEGORIES,
  MAX_DESCRIPTION_LENGTH,
  MAX_DISPLAY_NAME_LENGTH,
  MIN_PASSWORD_LENGTH,
  SECURITY_PIN_LENGTH,
} from './constants.js';
import { parseRupiahInput } from './currency.js';
import { isValidCalendarDate } from './date.js';

export function validateEmailAddress(email) {
  const cleanEmail = String(email ?? '').trim();
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return 'Masukkan alamat email yang valid.';
  }
  return '';
}

export function validatePasswordUpdate({ password, confirmPassword }) {
  if (String(password ?? '').length < MIN_PASSWORD_LENGTH) {
    return `Password minimal ${MIN_PASSWORD_LENGTH} karakter.`;
  }
  if (password !== confirmPassword) {
    return 'Konfirmasi password tidak cocok.';
  }
  return '';
}

export function validateAuthCredentials({ email, password, confirmPassword, requireConfirm = false }) {
  const emailError = validateEmailAddress(email);
  if (emailError) return emailError;

  if (String(password ?? '').length < MIN_PASSWORD_LENGTH) {
    return `Password minimal ${MIN_PASSWORD_LENGTH} karakter.`;
  }
  if (requireConfirm && password !== confirmPassword) {
    return 'Konfirmasi password tidak cocok.';
  }
  return '';
}

export function validateTransactionInput({
  amountRaw,
  description,
  transactionDate,
  category,
  requireCategory = false,
}) {
  const parsedAmount = parseRupiahInput(amountRaw);
  if (!parsedAmount) {
    return { error: 'Nominal harus berupa angka bulat Rupiah lebih dari 0.' };
  }

  const cleanDescription = String(description ?? '').trim();
  if (!cleanDescription) {
    return { error: 'Keterangan transaksi wajib diisi.' };
  }
  if (cleanDescription.length > MAX_DESCRIPTION_LENGTH) {
    return {
      error: `Keterangan maksimal ${MAX_DESCRIPTION_LENGTH} karakter.`,
    };
  }

  if (!isValidCalendarDate(String(transactionDate ?? ''))) {
    return { error: 'Tanggal transaksi tidak valid.' };
  }

  if (requireCategory && !EXPENSE_CATEGORIES.includes(category)) {
    return { error: 'Pilih salah satu kategori pengeluaran yang valid.' };
  }

  return {
    error: '',
    value: {
      amount: parsedAmount,
      description: cleanDescription,
      transactionDate: String(transactionDate).trim(),
      ...(requireCategory ? { category } : {}),
    },
  };
}

export function validateDisplayName(displayName) {
  const clean = String(displayName ?? '').trim();
  if (!clean) {
    return { error: '', value: null };
  }
  if (clean.length > MAX_DISPLAY_NAME_LENGTH) {
    return {
      error: `Nama panggilan maksimal ${MAX_DISPLAY_NAME_LENGTH} karakter.`,
    };
  }
  return { error: '', value: clean };
}

export function validateBudgetLimit(amountRaw) {
  const parsedAmount = parseRupiahInput(amountRaw);
  if (!parsedAmount) {
    return { error: 'Batas budget harus berupa angka bulat Rupiah lebih dari 0.' };
  }
  return { error: '', value: parsedAmount };
}

export function validateSecurityPin({ pin, confirmPin, requireConfirm = false }) {
  const cleanPin = String(pin ?? '').trim();
  if (!new RegExp(`^\\d{${SECURITY_PIN_LENGTH}}$`).test(cleanPin)) {
    return `PIN keamanan harus tepat ${SECURITY_PIN_LENGTH} digit angka.`;
  }
  if (requireConfirm && cleanPin !== String(confirmPin ?? '').trim()) {
    return 'Konfirmasi PIN keamanan tidak cocok.';
  }
  return '';
}
