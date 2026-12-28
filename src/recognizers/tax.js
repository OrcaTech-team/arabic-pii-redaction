/** Egyptian tax registration numbers (9 digits, usually 3-3-3). */
import { TYPES } from '../types.js';

const GROUPED = /(?<!\d)\d{3}-\d{3}-\d{3}(?!\d)/g;
const LABELLED = /(?:الرقم الضريبي|البطاقة الضريبية|tax\s*(?:id|number|no\.?))\D{0,12}(\d{9})(?!\d)/gi;

/**
 * @param {string} text
 * @returns {import('../types.js').Span[]}
 */
export function findTaxIds(text) {
  /** @type {import('../types.js').Span[]} */
  const spans = [];
  let match;
  while ((match = GROUPED.exec(text))) {
    spans.push({
      type: TYPES.TAX_ID,
      start: match.index,
      end: match.index + match[0].length,
      valid: true,
      confidence: 0.9,
      recognizer: 'tax',
    });
  }
  while ((match = LABELLED.exec(text))) {
    const digits = match[1];
    const start = match.index + match[0].lastIndexOf(digits);
    spans.push({
      type: TYPES.TAX_ID,
      start,
      end: start + digits.length,
      valid: true,
      confidence: 0.95,
      recognizer: 'tax',
    });
  }
  return spans;
}
