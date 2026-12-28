/** Mobile and landline numbers for Egypt, Saudi Arabia and the UAE. */
import { TYPES } from '../types.js';

/** @type {ReadonlyArray<{country: string, re: RegExp}>} */
const MOBILE_PATTERNS = Object.freeze([
  { country: 'EG', re: /(?<!\d)(?:\+?20|0020|0)1[0125]\d{8}(?!\d)/g },
  { country: 'SA', re: /(?<!\d)(?:\+?966|00966|0)5\d{8}(?!\d)/g },
  { country: 'AE', re: /(?<!\d)(?:\+?971|00971|0)5\d{8}(?!\d)/g },
]);

/** Area codes for landlines: Egypt (2, 3, 4x-9x), Saudi (11-17), UAE (2-9). */
const LANDLINE_PATTERNS = Object.freeze([
  // Egyptian landline area codes are 2 (Cairo), 3 (Alexandria) and 4x-9x;
  // the 5x range belongs to mobiles, so it is excluded on purpose.
  { country: 'EG', re: /(?<!\d)(?:\+?20|0020|0)(?:2|3|[46-9]\d)\s?\d{4}\s?\d{3,4}(?!\d)/g },
  { country: 'SA', re: /(?<!\d)(?:\+?966|00966|0)1[1-7]\s?\d{3}\s?\d{4}(?!\d)/g },
  { country: 'AE', re: /(?<!\d)(?:\+?971|00971|0)[2-9]\s?\d{3}\s?\d{4}(?!\d)/g },
]);

/**
 * @param {string} text
 * @returns {import('../types.js').Span[]}
 */
export function findPhones(text) {
  /** @type {import('../types.js').Span[]} */
  const spans = [];
  for (const { country, re } of MOBILE_PATTERNS) {
    let match;
    while ((match = re.exec(text))) {
      spans.push({
        type: TYPES.MOBILE,
        start: match.index,
        end: match.index + match[0].length,
        valid: true,
        confidence: 0.95,
        recognizer: 'phone',
        country,
      });
    }
  }
  for (const { country, re } of LANDLINE_PATTERNS) {
    let match;
    while ((match = re.exec(text))) {
      const digits = match[0].replace(/\D/g, '');
      if (digits.length < 8 || digits.length > 15) continue;
      spans.push({
        type: TYPES.LANDLINE,
        start: match.index,
        end: match.index + match[0].length,
        valid: true,
        confidence: 0.7,
        recognizer: 'phone',
        country,
      });
    }
  }
  return spans;
}
