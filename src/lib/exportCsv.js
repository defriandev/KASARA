import { toSafeInteger } from './finance.js';

const FORMULA_PREFIX_PATTERN = /^[\t\r ]*[=+\-@]/;

/**
 * Neutralizes spreadsheet formula injection (CWE-1236) and safely quotes RFC-4180 CSV cells.
 */
export function sanitizeCsvCell(value, { numeric = false } = {}) {
  if (value === null || value === undefined) return '';

  if (numeric) {
    return String(toSafeInteger(value));
  }

  let text = String(value);
  if (FORMULA_PREFIX_PATTERN.test(text)) {
    text = `'${text}`;
  }

  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

/**
 * Builds a UTF-8 BOM CSV string compatible with Excel, Google Sheets, and Apple Numbers.
 */
export function buildTransactionsCsv(transactions = []) {
  const headers = ['Tanggal', 'Tipe', 'Kategori', 'Keterangan', 'Nominal (IDR)'];
  const lines = [headers.map((h) => sanitizeCsvCell(h)).join(',')];

  for (const tx of transactions) {
    const isIncome = tx.type === 'income';
    const row = [
      sanitizeCsvCell(tx.transaction_date || ''),
      sanitizeCsvCell(isIncome ? 'Pemasukan' : 'Pengeluaran'),
      sanitizeCsvCell(isIncome ? 'Pemasukan' : tx.category || 'Lainnya'),
      sanitizeCsvCell(tx.description || ''),
      sanitizeCsvCell(tx.amount, { numeric: true }),
    ];
    lines.push(row.join(','));
  }

  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

export function downloadCsvFile({ filename, content }) {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
