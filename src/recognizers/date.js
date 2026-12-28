/** Dates of birth, in the shapes people actually type. */
import { TYPES } from '../types.js';

const ARABIC_MONTHS = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'ابريل',
  'مايو',
  'يونيو',
  'يوليو',
  'أغسطس',
  'اغسطس',
  'سبتمبر',
  'أكتوبر',
  'اكتوبر',
  'نوفمبر',
  'ديسمبر',
];

const MIN_YEAR = 1900;

/**
 * @param {number} year
 * @param {number} month
 * @param {number} day
 * @returns {boolean}
 */
export function plausibleBirthDate(year, month, day) {
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) return false;
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const maxYear = new Date().getUTCFullYear() - 12;
  return year >= MIN_YEAR && year <= maxYear;
}

/**
 * @param {string} text
 * @returns {import('../types.js').Span[]}
 */
export function findDates(text) {
  /** @type {import('../types.js').Span[]} */
  const spans = [];

  const numeric = /(?<!\d)(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?!\d)/g;
  let match;
  while ((match = numeric.exec(text))) {
    const [raw, day, month, year] = match;
    if (!plausibleBirthDate(Number(year), Number(month), Number(day))) continue;
    spans.push({
      type: TYPES.DOB,
      start: match.index,
      end: match.index + raw.length,
      valid: true,
      confidence: 0.8,
      recognizer: 'date',
    });
  }

  const iso = /(?<!\d)(\d{4})-(\d{2})-(\d{2})(?!\d)/g;
  while ((match = iso.exec(text))) {
    const [raw, year, month, day] = match;
    if (!plausibleBirthDate(Number(year), Number(month), Number(day))) continue;
    spans.push({
      type: TYPES.DOB,
      start: match.index,
      end: match.index + raw.length,
      valid: true,
      confidence: 0.8,
      recognizer: 'date',
    });
  }

  const named = new RegExp(`(?<!\\d)(\\d{1,2})\\s+(${ARABIC_MONTHS.join('|')})\\s+(\\d{4})(?!\\d)`, 'g');
  while ((match = named.exec(text))) {
    const [raw, day, monthName, year] = match;
    const index = ARABIC_MONTHS.indexOf(monthName);
    const month = Math.floor(index / 1) + 1;
    if (!plausibleBirthDate(Number(year), month, Number(day))) continue;
    spans.push({
      type: TYPES.DOB,
      start: match.index,
      end: match.index + raw.length,
      valid: true,
      confidence: 0.85,
      recognizer: 'date',
    });
  }

  return spans;
}
