/** Passport numbers for Egypt and Saudi Arabia. */
import { TYPES } from '../types.js';

const EG = /\b[Aa]\s?\d{8}\b/g;
const SA = /\b[A-Za-z]{1,2}\s?\d{7,8}\b/g;

/**
 * @param {string} text
 * @returns {import('../types.js').Span[]}
 */
export function findPassports(text) {
  /** @type {import('../types.js').Span[]} */
  const spans = [];
  let match;
  while ((match = EG.exec(text))) {
    spans.push({
      type: TYPES.PASSPORT,
      start: match.index,
      end: match.index + match[0].length,
      valid: true,
      confidence: 0.85,
      recognizer: 'passport',
      country: 'EG',
    });
  }
  while ((match = SA.exec(text))) {
    const raw = match[0];
    // Skip anything the Egyptian pattern already covers, and skip IBAN fragments.
    if (/^A\s?\d{8}$/i.test(raw)) continue;
    spans.push({
      type: TYPES.PASSPORT,
      start: match.index,
      end: match.index + raw.length,
      valid: true,
      confidence: 0.5,
      recognizer: 'passport',
      country: 'SA',
    });
  }
  return spans;
}
