import { TIMEZONE } from './constants.js';

const MONTH_PATTERN = /^(\d{4})-(0[1-9]|1[0-2])$/;
const DATE_PATTERN = /^(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

/**
 * Validates that YYYY-MM-DD represents a real calendar date
 * (rejects impossible dates such as 2026-02-31 or 2026-02-29).
 */
export function isValidCalendarDate(dateStr) {
  if (typeof dateStr !== 'string') return false;
  const trimmed = dateStr.trim();
  const match = DATE_PATTERN.exec(trimmed);
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utcDate = new Date(Date.UTC(year, month - 1, day));

  return (
    utcDate.getUTCFullYear() === year &&
    utcDate.getUTCMonth() === month - 1 &&
    utcDate.getUTCDate() === day
  );
}

/**
 * Returns today's calendar date (YYYY-MM-DD) strictly in Asia/Jakarta timezone.
 */
export function getJakartaToday(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/**
 * Returns current month string (YYYY-MM) strictly in Asia/Jakarta timezone.
 */
export function getJakartaCurrentMonth(now = new Date()) {
  return getJakartaToday(now).slice(0, 7);
}

/**
 * Computes consistent inclusive-start / exclusive-end DATE bounds for a month.
 */
export function getMonthRange(yearMonth) {
  const match = MONTH_PATTERN.exec(yearMonth);
  if (!match) {
    throw new Error(`Format bulan tidak valid: ${yearMonth}`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;

  return {
    startDate: `${yearMonth}-01`,
    nextMonthStartDate: `${nextYear}-${String(nextMonth).padStart(2, '0')}-01`,
  };
}

/**
 * Shifts a YYYY-MM month string by delta months without Date timezone drift.
 */
export function shiftMonth(yearMonth, delta) {
  const match = MONTH_PATTERN.exec(yearMonth);
  if (!match) {
    throw new Error(`Format bulan tidak valid: ${yearMonth}`);
  }
  const totalMonths = Number(match[1]) * 12 + (Number(match[2]) - 1) + delta;
  const nextYear = Math.floor(totalMonths / 12);
  const nextMonth = ((totalMonths % 12) + 12) % 12 + 1;
  return `${nextYear}-${String(nextMonth).padStart(2, '0')}`;
}

/**
 * Formats YYYY-MM as Indonesian month + year, e.g. "Desember 2026".
 */
export function formatMonthLabel(yearMonth) {
  const match = MONTH_PATTERN.exec(yearMonth);
  if (!match) return yearMonth;
  const utcDate = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 1));
  return new Intl.DateTimeFormat('id-ID', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(utcDate);
}

/**
 * Formats YYYY-MM-DD as Indonesian short date, e.g. "29 Des 2026".
 */
export function formatDisplayDate(dateStr) {
  if (!isValidCalendarDate(dateStr)) return dateStr;
  const [year, month, day] = dateStr.trim().split('-').map(Number);
  const utcDate = new Date(Date.UTC(year, month - 1, day));
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(utcDate);
}

export function isDateInMonth(dateStr, yearMonth) {
  return typeof dateStr === 'string' && dateStr.startsWith(`${yearMonth}-`);
}
