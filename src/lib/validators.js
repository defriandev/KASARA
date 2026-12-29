import {
  EXPENSE_CATEGORIES,
  MAX_DESCRIPTION_LENGTH,
  MIN_PASSWORD_LENGTH,
} from './constants.js';
import { parseRupiahInput } from './currency.js';

export function validateAuthCredentials({ email, password, confirmPassword, requireConfirm = false }) {
  const cleanEmail = String(email ?? '').trim();
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return 'Masukkan alamat email yang valid.';
  }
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

  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(transactionDate ?? ''))) {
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
      transactionDate,
      ...(requireCategory ? { category } : {}),
    },
  };
}
