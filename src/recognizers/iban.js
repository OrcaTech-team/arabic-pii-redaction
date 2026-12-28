/** IBAN for Egypt, Saudi Arabia and the UAE, checked with mod-97. */
import { TYPES } from '../types.js';

/** @type {Readonly<Record<string, number>>} */
export const IBAN_LENGTHS = Object.freeze({ EG: 29, SA: 24, AE: 23 });

/**
 * @param {string} value
 * @returns {{shape: boolean, checksum: boolean}}
 */
export function isValidIban(value) {
  const compact = String(value).replace(/[\s-]/g, '').toUpperCase();
  const country = compact.slice(0, 2);
  const expected = IBAN_LENGTHS[country];
  if (!expected || compact.length !== expected || !/^[A-Z]{2}\d{2}[A-Z0-9]+$/.test(compact)) {
    return { shape: false, checksum: false };
  }
  const rearranged = compact.slice(4) + compact.slice(0, 4);
  const numeric = rearranged.replace(/[A-Z]/g, (ch) => String(ch.charCodeAt(0) - 55));
  let remainder = 0;
  for (const digit of numeric) remainder = (remainder * 10 + Number(digit)) % 97;
  return { shape: true, checksum: remainder === 1 };
}

/**
 * @param {string} text
 * @returns {import('../types.js').Span[]}
 */
export function findIbans(text) {
  /** @type {import('../types.js').Span[]} */
  const spans = [];
  const pattern = /\b([A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]){11,32})\b/g;
  let match;
  while ((match = pattern.exec(text))) {
    const raw = match[1];
    const result = isValidIban(raw);
    if (!result.shape) continue;
    spans.push({
      type: TYPES.IBAN,
      start: match.index,
      end: match.index + raw.length,
      valid: result.checksum,
      confidence: result.checksum ? 1 : 0.7,
      recognizer: 'iban',
    });
  }
  return spans;
}
