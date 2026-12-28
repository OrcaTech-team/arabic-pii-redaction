/** Payment cards: shape first, Luhn second. */
import { TYPES } from '../types.js';

/**
 * Luhn check digit validation.
 * @param {string} value digits, spaces or dashes
 * @returns {boolean}
 */
export function luhn(value) {
  const digits = String(value).replace(/\D/g, '');
  if (digits.length < 12) return false;
  let sum = 0;
  let double = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let digit = Number(digits[i]);
    if (double) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    double = !double;
  }
  return sum % 10 === 0;
}

/**
 * @param {string} text
 * @returns {import('../types.js').Span[]}
 */
export function findCards(text) {
  /** @type {import('../types.js').Span[]} */
  const spans = [];
  const pattern = /\b(?:\d[ -]?){12,18}\d\b/g;
  let match;
  while ((match = pattern.exec(text))) {
    const raw = match[0];
    const digits = raw.replace(/\D/g, '');
    if (digits.length < 13 || digits.length > 19) continue;
    if (!/^[2-6]/.test(digits)) continue;
    const valid = luhn(digits);
    spans.push({
      type: TYPES.CARD,
      start: match.index,
      end: match.index + raw.length,
      valid,
      confidence: valid ? 1 : 0.6,
      recognizer: 'card',
    });
  }
  return spans;
}
