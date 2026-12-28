/** Egyptian licence plates: three separate Arabic letters and up to four digits. */
import { TYPES } from '../types.js';

// A plate is printed as three separate letters and then the digits, so the
// letters must be space-separated: that one rule keeps "رقم 4764" out.
const LETTERS = 'أإابجدرسطصعقكلمنهوي';
const PLATE = new RegExp(`(?<![\\u0621-\\u064A])(?:[${LETTERS}]\\s){2}[${LETTERS}]\\s?\\d{3,4}(?![\\d])`, 'g');

/**
 * @param {string} text
 * @returns {import('../types.js').Span[]}
 */
export function findPlates(text) {
  /** @type {import('../types.js').Span[]} */
  const spans = [];
  let match;
  while ((match = PLATE.exec(text))) {
    spans.push({
      type: TYPES.PLATE,
      start: match.index,
      end: match.index + match[0].length,
      valid: true,
      confidence: 0.6,
      recognizer: 'plate',
    });
  }
  return spans;
}
